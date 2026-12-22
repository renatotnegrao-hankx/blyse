// Blyse — ORÇAMENTO INTELIGENTE (servidor).
//
// A cliente escolhe serviços e características; o SERVIDOR busca os preços no banco e calcula
// (orcamento_motor.js). O app nunca envia valores — não há como a cliente mexer no preço.
//
// barbearias/{bid}/orcamentos/{oid}       orçamento (só o servidor grava)
//   .../orcamentos/{oid}/fotos/{fid}      fotos da cliente (privadas: ela, o salão e as profissionais)
// barbearias/{bid}/orc_config/geral       configurações do módulo (salão grava)
// barbearias/{bid}/orc_caracteristicas    biblioteca do simulador (salão grava)
// barbearias/{bid}/orc_adicionais         adicionais (salão grava)
// barbearias/{bid}/orc_modelos            modelos prontos de orçamento (salão grava)
// barbearias/{bid}/orc_historico          histórico de alteração de preços (só o servidor grava)
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const { logger } = require('firebase-functions');
const admin = require('firebase-admin');
const { calcularOrcamento, ErroOrcamento } = require('./orcamento_motor');
const email = require('./email');

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const FieldValue = admin.firestore.FieldValue;
const Timestamp = admin.firestore.Timestamp;
const REGIAO = 'southamerica-east1';
const LIMITE_DIA = 20; // orçamentos por cliente por salão em 24 h
const STATUS_PRO = ['pendente', 'aprovado', 'recusado'];
const texto = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function precisaLogin(req) {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
  return req.auth.uid;
}

async function salao(bid) {
  if (typeof bid !== 'string' || !bid || bid.includes('/')) throw new HttpsError('invalid-argument', 'Salão inválido.');
  const b = await db.doc(`barbearias/${bid}`).get();
  if (!b.exists) throw new HttpsError('not-found', 'Salão não encontrado.');
  const d = b.data();
  const agora = Date.now();
  const ativa = (d.trialAte && d.trialAte.toMillis() > agora) || (d.assinaturaAte && d.assinaturaAte.toMillis() > agora);
  return { ref: b.ref, dados: d, ativa };
}

/** Dono do salão ou profissional vinculada (mesma regra do app). */
async function equipe(req, bid) {
  const uid = precisaLogin(req);
  const s = await salao(bid);
  if (s.dados.donoUid === uid) return { ...s, quem: 'dono', nome: req.auth.token.name || req.auth.token.email || 'Salão' };
  const email = (req.auth.token.email || '').toLowerCase();
  if (email) {
    const v = await db.doc(`vinculos/${email}/barbearias/${bid}`).get();
    if (v.exists && v.data().ativo !== false && v.data().profissionalId) {
      const p = await db.doc(`barbearias/${bid}/profissionais/${v.data().profissionalId}`).get();
      if (p.exists && (p.data().email || '').toLowerCase() === email) {
        return { ...s, quem: 'profissional', profissionalId: p.id, nome: p.data().nome || email };
      }
    }
  }
  throw new HttpsError('permission-denied', 'Só o salão e as profissionais dele podem fazer isso.');
}

async function configDe(bid) {
  const c = await db.doc(`barbearias/${bid}/orc_config/geral`).get();
  return { ativo: false, validadeDias: 7, exigeAprovacao: true, descontoCombinadoPct: 0, ...(c.exists ? c.data() : {}) };
}

function caracteristicasLimpa(c) {
  const out = {};
  if (!c || typeof c !== 'object') return out;
  for (const [k, v] of Object.entries(c).slice(0, 20)) {
    if (!/^[a-z0-9_]{1,40}$/.test(k)) continue;
    if (typeof v === 'string' && v.length <= 60) out[k] = v;
    else if (Array.isArray(v)) out[k] = v.filter((x) => typeof x === 'string' && x.length <= 60).slice(0, 12);
  }
  return out;
}

/** Busca no banco tudo o que entra no cálculo e calcula. */
async function calcular(bid, entrada) {
  const ids = Array.isArray(entrada.servicoIds) ? [...new Set(entrada.servicoIds.filter((x) => typeof x === 'string' && x && !x.includes('/')))] : [];
  if (!ids.length) throw new HttpsError('invalid-argument', 'Escolha pelo menos um serviço.');
  if (ids.length > 12) throw new HttpsError('invalid-argument', 'Escolha no máximo 12 serviços.');
  const docs = await db.getAll(...ids.map((id) => db.doc(`barbearias/${bid}/servicos/${id}`)));
  if (docs.some((d) => !d.exists)) throw new HttpsError('not-found', 'Um dos serviços não existe mais. Atualize a página.');
  const servicos = docs.map((d) => ({ id: d.id, ...d.data() }));
  const [ads, config] = await Promise.all([db.collection(`barbearias/${bid}/orc_adicionais`).get(), configDe(bid)]);
  const caracteristicas = caracteristicasLimpa(entrada.caracteristicas);
  const escolhidos = (Array.isArray(entrada.adicionais) ? entrada.adicionais : []).slice(0, 20)
    .filter((a) => a && typeof a.id === 'string').map((a) => ({ id: a.id, qtd: Number(a.qtd) || 1 }));
  try {
    const r = calcularOrcamento({ servicos, adicionais: ads.docs.map((d) => ({ id: d.id, ...d.data() })), config, caracteristicas, escolhidos });
    return { r, caracteristicas, escolhidos, config, servicos };
  } catch (e) {
    if (e instanceof ErroOrcamento) throw new HttpsError('failed-precondition', e.message);
    throw e;
  }
}

function validadeDe(config) {
  const dias = Math.max(1, Math.min(90, Math.round(Number(config.validadeDias) || 7)));
  return Timestamp.fromMillis(Date.now() + dias * 86400000);
}

// ---------------------------------------------------------------- cliente

/** Prévia do valor (sem gravar). */
exports.orcCalcular = onCall({ region: REGIAO }, async (req) => {
  precisaLogin(req);
  const bid = req.data?.barbeariaId;
  const s = await salao(bid);
  const { r } = await calcular(bid, req.data || {});
  const config = await configDe(bid);
  if (config.ativo === false || !s.ativa) throw new HttpsError('failed-precondition', 'Este salão não está recebendo orçamentos on-line agora.');
  return r;
});

/** Cria o orçamento com o retrato (snapshot) dos preços de agora. */
exports.orcCriar = onCall({ region: REGIAO }, async (req) => {
  const uid = precisaLogin(req);
  const d = req.data || {};
  const bid = d.barbeariaId;
  const s = await salao(bid);
  const { r, caracteristicas, escolhidos, config } = await calcular(bid, d);
  if (config.ativo === false || !s.ativa) throw new HttpsError('failed-precondition', 'Este salão não está recebendo orçamentos on-line agora.');

  const ontem = Timestamp.fromMillis(Date.now() - 86400000);
  const recentes = await db.collection(`barbearias/${bid}/orcamentos`).where('clienteUid', '==', uid).where('criadoEm', '>', ontem).count().get();
  if (recentes.data().count >= LIMITE_DIA) throw new HttpsError('resource-exhausted', 'Você já fez muitos orçamentos hoje neste salão. Tente amanhã.');

  let profissional = null;
  if (typeof d.profissionalId === 'string' && d.profissionalId && !d.profissionalId.includes('/')) {
    const p = await db.doc(`barbearias/${bid}/profissionais/${d.profissionalId}`).get();
    if (!p.exists || p.data().ativo === false) throw new HttpsError('not-found', 'Profissional indisponível.');
    profissional = { id: p.id, nome: p.data().nome || '' };
  }
  const u = await db.doc(`users/${uid}`).get();
  const quimica = {};
  if (d.quimica && typeof d.quimica === 'object') {
    for (const [k, v] of Object.entries(d.quimica).slice(0, 20)) {
      if (/^[a-z0-9_]{1,40}$/.test(k)) quimica[k] = texto(String(v), 120);
    }
  }
  const automatico = r.fechado && config.exigeAprovacao === false;
  const ref = db.collection(`barbearias/${bid}/orcamentos`).doc();
  const doc = {
    barbeariaId: bid,
    clienteUid: uid,
    clienteNome: texto(u.data()?.nome || req.auth.token.name || '', 80) || 'Cliente',
    clienteEmail: (req.auth.token.email || '').toLowerCase(),
    clienteTelefone: texto(u.data()?.telefone || '', 30),
    profissionalId: profissional?.id || '',
    profissionalNome: profissional?.nome || '',
    servicoIds: r.itens.map((i) => i.servicoId),
    servicoNomes: r.itens.map((i) => i.nome),
    caracteristicas,
    adicionaisEscolhidos: escolhidos,
    quimica,
    desejado: texto(d.desejado, 1000),
    observacoes: texto(d.observacoes, 1000),
    referenciaVisual: texto(d.referenciaVisual, 200),
    calculo: r,
    totalMin: r.total.min,
    totalMax: r.total.max,
    fechado: r.fechado,
    precisaAvaliacao: r.precisaAvaliacao,
    duracaoTotalMin: r.duracaoTotalMin,
    status: automatico ? 'aprovado' : 'pendente',
    versao: 1,
    versoes: [],
    validoAte: validadeDe(config),
    criadoEm: FieldValue.serverTimestamp(),
    atualizadoEm: FieldValue.serverTimestamp(),
    fotosQtd: 0,
    agendamentoId: '',
  };
  await ref.set(doc);
  return { id: ref.id, ...r, status: doc.status, validoAte: doc.validoAte.toMillis() };
});

/** Envia o orçamento para o e-mail da cliente (só a dona do orçamento pede). */
exports.orcEnviarEmail = onCall({ region: REGIAO, secrets: email.SEGREDOS_EMAIL }, async (req) => {
  const uid = precisaLogin(req);
  const { barbeariaId: bid, orcamentoId: oid } = req.data || {};
  if (typeof bid !== 'string' || !bid || bid.includes('/') || typeof oid !== 'string' || !oid || oid.includes('/')) {
    throw new HttpsError('invalid-argument', 'Orçamento inválido.');
  }
  const snap = await db.doc(`barbearias/${bid}/orcamentos/${oid}`).get();
  if (!snap.exists || snap.data().clienteUid !== uid) throw new HttpsError('not-found', 'Orçamento não encontrado.');
  if (!email.emailConfigurado()) return { enviado: false, motivo: 'O envio de e-mails ainda não foi configurado no Blyse.' };
  const o = snap.data();
  const para = o.clienteEmail || req.auth.token.email || '';
  if (!para) return { enviado: false, motivo: 'Sua conta não tem e-mail cadastrado.' };
  const salaoSnap = await db.doc(`barbearias/${bid}`).get();
  const nomeSalao = (salaoSnap.data() || {}).nome || 'Salão';
  const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const faixa = (a, b) => (Number(a) === Number(b) ? brl(a) : `${brl(a)} a ${brl(b)}`);
  const e = email.escHtml;
  const itens = (o.calculo && o.calculo.itens) || [];
  const validade = o.validoAte && o.validoAte.toDate ? o.validoAte.toDate().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '';
  const total = faixa(o.totalMin, o.totalMax);
  const situacao = o.precisaAvaliacao ? 'Precisa de avaliação presencial' : o.status === 'aprovado' ? 'Aprovado pelo salão' : 'Aguardando a aprovação do salão';
  const link = `https://www.blyse.com.br/app/?s=${encodeURIComponent(bid)}`;
  const linhasTxt = itens.map((i) => `- ${i.nome}: ${faixa(i.min, i.max)}`).join('\n');
  const textoEmail = `Seu orçamento em ${nomeSalao}\n\n${linhasTxt}\n\nTotal: ${total}\nSituação: ${situacao}${validade ? `\nVálido até ${validade}` : ''}\n\nPara agendar, abra o Blyse: ${link}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#2a1621">
  <div style="background:linear-gradient(135deg,#d4007a,#8a0a4c);color:#fff;border-radius:18px;padding:22px;text-align:center">
    <div style="font-size:14px;opacity:.9">${e(nomeSalao)}</div>
    <div style="font-size:20px;font-weight:800;margin-top:4px">SEU ORÇAMENTO</div>
    <div style="font-size:26px;font-weight:800;margin-top:6px">${e(total)}</div>
    <div style="font-size:13px;margin-top:6px">${e(situacao)}</div>
  </div>
  <table style="width:100%;border-collapse:collapse;margin-top:16px;font-size:15px">
    ${itens.map((i) => `<tr><td style="padding:8px 0;border-bottom:1px solid #f1d7e5">${e(i.nome)}</td><td style="padding:8px 0;border-bottom:1px solid #f1d7e5;text-align:right;font-weight:700">${e(faixa(i.min, i.max))}</td></tr>`).join('')}
  </table>
  ${o.profissionalNome ? `<p style="margin:14px 0 0">Profissional: <b>${e(o.profissionalNome)}</b></p>` : ''}
  ${validade ? `<p style="margin:6px 0 0;color:#7a6270">Válido até ${e(validade)}.</p>` : ''}
  <p style="text-align:center;margin:22px 0"><a href="${link}" style="background:#d4007a;color:#fff;text-decoration:none;padding:13px 26px;border-radius:30px;font-weight:700">Agendar pelo Blyse</a></p>
  <p style="font-size:12px;color:#9a8592;text-align:center">O orçamento também fica guardado no app, em "Meus orçamentos".</p>
</div>`;
  await email.enviarLivre(para, `Seu orçamento — ${nomeSalao}`, textoEmail, html, nomeSalao);
  await snap.ref.update({ emailEnviadoEm: FieldValue.serverTimestamp() });
  return { enviado: true, para };
});

/** Orçamento vencido: recalcula com os preços de hoje (nova versão, preserva a anterior). */
exports.orcReconfirmar = onCall({ region: REGIAO }, async (req) => {
  const uid = precisaLogin(req);
  const { barbeariaId: bid, orcamentoId: oid } = req.data || {};
  await salao(bid);
  const ref = db.doc(`barbearias/${bid}/orcamentos/${oid}`);
  const o = await ref.get();
  if (!o.exists || o.data().clienteUid !== uid) throw new HttpsError('not-found', 'Orçamento não encontrado.');
  const atual = o.data();
  if (['agendado', 'recusado'].includes(atual.status)) throw new HttpsError('failed-precondition', 'Este orçamento não pode ser reconfirmado.');
  const { r, config } = await calcular(bid, { servicoIds: atual.servicoIds, caracteristicas: atual.caracteristicas, adicionais: atual.adicionaisEscolhidos });
  await ref.update({
    versoes: FieldValue.arrayUnion(retrato(atual)),
    versao: (atual.versao || 1) + 1,
    calculo: r, totalMin: r.total.min, totalMax: r.total.max, fechado: r.fechado, precisaAvaliacao: r.precisaAvaliacao, duracaoTotalMin: r.duracaoTotalMin,
    status: r.fechado && config.exigeAprovacao === false ? 'aprovado' : 'pendente',
    validoAte: validadeDe(config),
    motivoVersao: 'Reconfirmado pela cliente com os preços atuais',
    atualizadoEm: FieldValue.serverTimestamp(),
  });
  return { ok: true, ...r };
});

function retrato(o) {
  return {
    versao: o.versao || 1, calculo: o.calculo || null, totalMin: o.totalMin ?? 0, totalMax: o.totalMax ?? 0, fechado: !!o.fechado,
    status: o.status || '', validoAte: o.validoAte || null, motivo: o.motivoVersao || '', por: o.versaoPor || '', em: o.atualizadoEm || o.criadoEm || null,
  };
}

/** Liga o orçamento ao agendamento criado na agenda do salão (a mesma agenda de sempre). */
exports.orcVincularAgendamento = onCall({ region: REGIAO }, async (req) => {
  const uid = precisaLogin(req);
  const { barbeariaId: bid, orcamentoId: oid, agendamentoId: aid } = req.data || {};
  const s = await salao(bid);
  // A cliente agenda o próprio orçamento; o salão/profissional pode converter qualquer orçamento do salão.
  let daEquipe = false;
  if (s.dados.donoUid === uid) daEquipe = true;
  else { try { await equipe(req, bid); daEquipe = true; } catch (_) { daEquipe = false; } }
  if (typeof aid !== 'string' || !aid || aid.includes('/')) throw new HttpsError('invalid-argument', 'Agendamento inválido.');
  const oref = db.doc(`barbearias/${bid}/orcamentos/${oid}`);
  const aref = db.doc(`barbearias/${bid}/agendamentos/${aid}`);
  const config = await configDe(bid);
  return db.runTransaction(async (t) => {
    const [o, a] = await Promise.all([t.get(oref), t.get(aref)]);
    if (!o.exists || !a.exists) throw new HttpsError('not-found', 'Orçamento ou agendamento não encontrado.');
    const od = o.data(), ad = a.data();
    if (!daEquipe && (od.clienteUid !== uid || ad.clienteUid !== uid)) throw new HttpsError('permission-denied', 'Este orçamento não é seu.');
    if (daEquipe && ad.clienteUid && od.clienteUid && ad.clienteUid !== od.clienteUid) throw new HttpsError('failed-precondition', 'O agendamento é de outra cliente.');
    if (od.status === 'recusado') throw new HttpsError('failed-precondition', 'Este orçamento foi recusado pelo salão.');
    if (od.agendamentoId && od.agendamentoId !== aid) throw new HttpsError('failed-precondition', 'Este orçamento já tem um agendamento.');
    if (!daEquipe && od.validoAte && od.validoAte.toMillis() < Date.now()) throw new HttpsError('failed-precondition', 'Este orçamento venceu. Reconfirme os valores antes de agendar.');
    const minutos = (ad.fim.toMillis() - ad.data.toMillis()) / 60000;
    const avaliacao = ad.orcamentoAvaliacao === true || req.data?.avaliacao === true;
    if (!daEquipe && !avaliacao && config.agendamentoImediato === false && od.status !== 'aprovado') {
      throw new HttpsError('failed-precondition', 'Aguarde o salão aprovar o orçamento para agendar.');
    }
    if (!avaliacao && minutos < (od.duracaoTotalMin || 0)) throw new HttpsError('failed-precondition', 'O horário é menor que a duração dos serviços.');
    // O valor do agendamento passa a ser o do orçamento (calculado pelo servidor)
    t.update(aref, {
      orcamentoId: oid,
      orcamentoAvaliacao: avaliacao,
      valor: avaliacao ? 0 : od.totalMin,
      valorMax: avaliacao ? 0 : od.totalMax,
      valorEstimado: avaliacao || !od.fechado,
    });
    t.update(oref, { status: 'agendado', agendamentoId: aid, agendadoComoAvaliacao: avaliacao, atualizadoEm: FieldValue.serverTimestamp() });
    return { ok: true };
  });
});

// ---------------------------------------------------------------- salão / profissional

/** Aprovar, recusar ou anotar. */
exports.orcStatus = onCall({ region: REGIAO }, async (req) => {
  const { barbeariaId: bid, orcamentoId: oid, status, observacao } = req.data || {};
  const eq = await equipe(req, bid);
  const ref = db.doc(`barbearias/${bid}/orcamentos/${oid}`);
  const o = await ref.get();
  if (!o.exists) throw new HttpsError('not-found', 'Orçamento não encontrado.');
  if (eq.quem === 'profissional' && o.data().profissionalId && o.data().profissionalId !== eq.profissionalId) {
    throw new HttpsError('permission-denied', 'Este orçamento é de outra profissional.');
  }
  const mud = { atualizadoEm: FieldValue.serverTimestamp() };
  if (status != null) {
    if (!STATUS_PRO.includes(status)) throw new HttpsError('invalid-argument', 'Situação inválida.');
    if (o.data().status === 'agendado') throw new HttpsError('failed-precondition', 'Orçamento já agendado: altere pela agenda.');
    mud.status = status;
    mud.respondidoPor = eq.nome;
    mud.respondidoEm = FieldValue.serverTimestamp();
  }
  if (observacao != null) mud.observacaoSalao = texto(observacao, 1000);
  await ref.update(mud);
  return { ok: true };
});

/** Nova versão feita pela profissional (ex.: depois de ver as fotos). Preserva a versão anterior. */
exports.orcNovaVersao = onCall({ region: REGIAO }, async (req) => {
  const { barbeariaId: bid, orcamentoId: oid, itens, motivo, aprovar } = req.data || {};
  const eq = await equipe(req, bid);
  const ref = db.doc(`barbearias/${bid}/orcamentos/${oid}`);
  const o = await ref.get();
  if (!o.exists) throw new HttpsError('not-found', 'Orçamento não encontrado.');
  const atual = o.data();
  if (atual.status === 'agendado') throw new HttpsError('failed-precondition', 'Orçamento já agendado.');
  if (!texto(motivo)) throw new HttpsError('invalid-argument', 'Informe o motivo da nova versão.');
  const calc = JSON.parse(JSON.stringify(atual.calculo || {}));
  const porId = new Map((Array.isArray(itens) ? itens : []).map((i) => [i && i.servicoId, i]));
  let min = 0, max = 0;
  for (const it of calc.itens || []) {
    const n = porId.get(it.servicoId);
    if (n) {
      const nmin = Math.round(Number(n.min) * 100), nmax = Math.round(Number(n.max ?? n.min) * 100);
      if (!(nmin >= 0) || !(nmax >= nmin) || nmax > 10000000) throw new HttpsError('invalid-argument', `Valor inválido em "${it.nome}".`);
      it.min = nmin / 100; it.max = nmax / 100; it.avaliacao = false; it.fechado = nmin === nmax; it.motivo = 'Valor revisado pelo salão';
      if (Number(n.duracaoMin) > 0) it.duracaoMin = Math.round(Number(n.duracaoMin));
    }
    min += Math.round(it.min * 100); max += Math.round(it.max * 100);
  }
  for (const l of calc.adicionais || []) { min += Math.round(l.min * 100); max += Math.round(l.max * 100); }
  const pct = calc.descontoPct || 0;
  const tmin = (min - Math.round(min * pct / 100)) / 100, tmax = (max - Math.round(max * pct / 100)) / 100;
  calc.subtotal = { min: min / 100, max: max / 100 };
  calc.desconto = { min: (min / 100) - tmin, max: (max / 100) - tmax };
  calc.total = { min: tmin, max: tmax };
  calc.fechado = tmin === tmax && (calc.itens || []).every((i) => !i.avaliacao);
  calc.precisaAvaliacao = !calc.fechado && (calc.itens || []).some((i) => i.avaliacao);
  calc.duracaoTotalMin = (calc.itens || []).reduce((t, i) => t + (i.duracaoMin || 0) + (i.intervaloMin || 0), 0);
  const config = await configDe(bid);
  await ref.update({
    versoes: FieldValue.arrayUnion(retrato(atual)),
    versao: (atual.versao || 1) + 1,
    calculo: calc, totalMin: tmin, totalMax: tmax, fechado: calc.fechado, precisaAvaliacao: calc.precisaAvaliacao, duracaoTotalMin: calc.duracaoTotalMin,
    status: aprovar === false ? 'pendente' : 'aprovado',
    validoAte: validadeDe(config),
    motivoVersao: texto(motivo), versaoPor: eq.nome,
    atualizadoEm: FieldValue.serverTimestamp(),
  });
  return { ok: true };
});

// ---------------------------------------------------------------- histórico de preços

function resumoPreco(d) {
  if (!d) return null;
  return { preco: d.preco ?? null, orcamento: d.orcamento ?? null, valor: d.valor ?? null, pct: d.pct ?? null, valores: d.valores ?? null, cobranca: d.cobranca ?? null };
}

async function registrar(event, tipo) {
  const antes = event.data.before.exists ? event.data.before.data() : null;
  const depois = event.data.after.exists ? event.data.after.data() : null;
  const a = JSON.stringify(resumoPreco(antes)), b = JSON.stringify(resumoPreco(depois));
  if (a === b) return;
  const ref = depois || antes;
  await db.collection(`barbearias/${event.params.bid}/orc_historico`).add({
    tipo, itemId: event.params.id, nome: ref.nome || '',
    anterior: resumoPreco(antes), novo: resumoPreco(depois),
    responsavel: (depois && depois.alteradoPor) || '', motivo: (depois && depois.motivoAlteracao) || '',
    em: FieldValue.serverTimestamp(),
  });
  logger.info('preço alterado', { bid: event.params.bid, tipo, id: event.params.id });
}

exports.orcHistoricoServico = onDocumentWritten({ region: REGIAO, document: 'barbearias/{bid}/servicos/{id}' }, (e) => registrar(e, 'servico'));
exports.orcHistoricoAdicional = onDocumentWritten({ region: REGIAO, document: 'barbearias/{bid}/orc_adicionais/{id}' }, (e) => registrar(e, 'adicional'));

/** Conta as fotos enviadas (para o painel). */
exports.orcContarFotos = onDocumentWritten({ region: REGIAO, document: 'barbearias/{bid}/orcamentos/{oid}/fotos/{fid}' }, async (e) => {
  const n = (e.data.after.exists ? 1 : 0) - (e.data.before.exists ? 1 : 0);
  if (n) await db.doc(`barbearias/${e.params.bid}/orcamentos/${e.params.oid}`).update({ fotosQtd: FieldValue.increment(n) }).catch(() => {});
});

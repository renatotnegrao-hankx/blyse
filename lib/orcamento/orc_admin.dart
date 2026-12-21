// Orçamento Inteligente — área do salão / profissional:
// gestão de orçamentos, serviços e tabela de preços, simulador visual, adicionais, modelos,
// configurações e histórico de preços.
import 'dart:convert';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../core/config.dart';
import '../core/util.dart';
import '../core/widgets.dart';
import 'orc_agendar.dart';
import 'orc_base.dart';
import 'orc_resultado.dart';

/// Menu "Orçamento inteligente". Com [profissionalId], mostra só a gestão (a profissional não altera preços).
class OrcamentoAdminPage extends StatelessWidget {
  final String bid;
  final String? profissionalId;
  const OrcamentoAdminPage({super.key, required this.bid, this.profissionalId});

  @override
  Widget build(BuildContext context) {
    if (profissionalId != null) return GestaoOrcamentos(bid: bid, profissionalId: profissionalId);
    final abas = <(String, Widget)>[
      ('Orçamentos', GestaoOrcamentos(bid: bid)),
      ('Serviços e preços', _Servicos(bid: bid)),
      ('Simulador visual', _Simulador(bid: bid)),
      ('Adicionais', _Adicionais(bid: bid)),
      ('Modelos', _Modelos(bid: bid)),
      ('Configurações', _Config(bid: bid)),
      ('Histórico de preços', _Historico(bid: bid)),
    ];
    return DefaultTabController(
      length: abas.length,
      child: Column(children: [
        Material(
          color: superficie,
          child: TabBar(isScrollable: true, tabAlignment: TabAlignment.start, tabs: [for (final a in abas) Tab(text: a.$1)]),
        ),
        Expanded(child: TabBarView(children: [for (final a in abas) a.$2])),
      ]),
    );
  }
}

Widget _largura(Widget w) => Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 980), child: w));

// =================================================================== GESTÃO DE ORÇAMENTOS

class GestaoOrcamentos extends StatefulWidget {
  final String bid;
  final String? profissionalId;
  const GestaoOrcamentos({super.key, required this.bid, this.profissionalId});
  @override
  State<GestaoOrcamentos> createState() => _GestaoOrcamentosState();
}

class _GestaoOrcamentosState extends State<GestaoOrcamentos> {
  int _dias = 30; // 0 = todos
  String _status = '';
  String _prof = '';
  String _servico = '';
  final _cliente = TextEditingController();

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: orcCol(widget.bid, 'orcamentos').orderBy('criadoEm', descending: true).limit(600).snapshots(),
      builder: (c, s) {
        if (s.hasError) return ErroTela(s.error);
        if (!s.hasData) return const Center(child: CircularProgressIndicator());
        final todos = s.data!.docs;
        final desde = _dias == 0 ? null : DateTime.now().subtract(Duration(days: _dias));
        final noPeriodo = todos.where((d) {
          final em = toDate(d.data()['criadoEm']) ?? DateTime.now();
          return desde == null || em.isAfter(desde);
        }).toList();
        final cont = <String, int>{};
        for (final d in noPeriodo) {
          final st = statusEfetivo(d.data());
          cont[st] = (cont[st] ?? 0) + 1;
        }
        final total = noPeriodo.length;
        final conversao = total == 0 ? 0 : ((cont['agendado'] ?? 0) * 100 / total).round();
        final busca = _cliente.text.trim().toLowerCase();
        final profs = <String, String>{};
        final servs = <String, String>{};
        for (final d in todos) {
          if (str(d.data()['profissionalId']).isNotEmpty) profs[str(d.data()['profissionalId'])] = str(d.data()['profissionalNome']);
          final ids = listaTextos(d.data()['servicoIds']), nomes = listaTextos(d.data()['servicoNomes']);
          for (var i = 0; i < ids.length; i++) {
            servs[ids[i]] = i < nomes.length ? nomes[i] : ids[i];
          }
        }
        final lista = noPeriodo.where((d) {
          final m = d.data();
          if (_status.isNotEmpty && statusEfetivo(m) != _status) return false;
          if (_prof.isNotEmpty && str(m['profissionalId']) != _prof) return false;
          if (_servico.isNotEmpty && !listaTextos(m['servicoIds']).contains(_servico)) return false;
          if (busca.isNotEmpty && !'${m['clienteNome']} ${m['clienteEmail']} ${m['clienteTelefone']}'.toLowerCase().contains(busca)) return false;
          return true;
        }).toList();
        return ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 40), children: [
          _largura(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            LayoutBuilder(builder: (context, cx) {
              final porLinha = cx.maxWidth >= 800 ? 4 : 2;
              final w = (cx.maxWidth - 8 * (porLinha - 1)) / porLinha;
              Widget ind(String t, String v, IconData i, Color cor) => SizedBox(width: w, child: Indicador(titulo: t, valor: v, icone: i, cor: cor));
              return Wrap(spacing: 8, runSpacing: 8, children: [
                ind('Total de orçamentos', '$total', Icons.request_quote_outlined, dourado),
                ind('Pendentes', '${cont['pendente'] ?? 0}', Icons.hourglass_top, corStatus('pendente')),
                ind('Aprovados', '${cont['aprovado'] ?? 0}', Icons.check_circle_outline, corStatus('aprovado')),
                ind('Recusados', '${cont['recusado'] ?? 0}', Icons.cancel_outlined, corStatus('recusado')),
                ind('Agendados', '${cont['agendado'] ?? 0}', Icons.event_available, corStatus('agendado')),
                ind('Expirados', '${cont['expirado'] ?? 0}', Icons.event_busy, corStatus('expirado')),
                ind('Taxa de conversão', '$conversao%', Icons.trending_up, verdeOk),
              ]);
            }),
            const SizedBox(height: 12),
            Wrap(spacing: 8, runSpacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
              _filtro<int>('Período', _dias, {7: '7 dias', 30: '30 dias', 90: '90 dias', 365: '12 meses', 0: 'Tudo'}, (v) => setState(() => _dias = v)),
              _filtro<String>('Situação', _status, {'': 'Todas', ...nomesStatus}, (v) => setState(() => _status = v)),
              if (profs.isNotEmpty) _filtro<String>('Profissional', _prof, {'': 'Todas', ...profs}, (v) => setState(() => _prof = v)),
              if (servs.isNotEmpty) _filtro<String>('Serviço', _servico, {'': 'Todos', ...servs}, (v) => setState(() => _servico = v)),
              SizedBox(
                width: 220,
                child: TextField(
                  controller: _cliente,
                  decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'Cliente', isDense: true),
                  onChanged: (_) => setState(() {}),
                ),
              ),
            ]),
            const SizedBox(height: 10),
            if (todos.isEmpty)
              const Padding(
                padding: EdgeInsets.only(top: 40),
                child: Vazio('Nenhum orçamento ainda. Ative o orçamento on-line em Configurações e divulgue o link do salão.',
                    icone: Icons.request_quote_outlined),
              )
            else if (lista.isEmpty)
              const Padding(padding: EdgeInsets.only(top: 30), child: Vazio('Nenhum orçamento com esses filtros.', icone: Icons.filter_alt_off))
            else
              for (final d in lista) _CartaoOrc(bid: widget.bid, doc: d, profissionalId: widget.profissionalId),
          ])),
        ]);
      },
    );
  }

  Widget _filtro<T>(String rot, T valor, Map<T, String> ops, ValueChanged<T> mudou) => SizedBox(
        width: 190,
        child: DropdownButtonFormField<T>(
          isExpanded: true,
          initialValue: ops.containsKey(valor) ? valor : ops.keys.first,
          decoration: InputDecoration(labelText: rot, isDense: true),
          items: [for (final e in ops.entries) DropdownMenuItem(value: e.key, child: Text(e.value, overflow: TextOverflow.ellipsis))],
          onChanged: (v) {
            if (v != null) mudou(v);
          },
        ),
      );
}

class _CartaoOrc extends StatelessWidget {
  final String bid;
  final Doc doc;
  final String? profissionalId;
  const _CartaoOrc({required this.bid, required this.doc, this.profissionalId});
  @override
  Widget build(BuildContext context) {
    final m = doc.data();
    final st = statusEfetivo(m);
    final em = toDate(m['criadoEm']);
    return Card(
      child: ListTile(
        onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => DetalheOrcamentoEquipe(bid: bid, oid: doc.id, profissionalId: profissionalId))),
        title: Text(str(m['clienteNome']), style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text('${listaTextos(m['servicoNomes']).join(' + ')}\n'
            '${em == null ? '' : fmtDataHora(em)}${str(m['profissionalNome']).isEmpty ? '' : ' · ${m['profissionalNome']}'}'
            '${toInt(m['fotosQtd']) > 0 ? ' · ${toInt(m['fotosQtd'])} foto(s)' : ''}${toInt(m['versao']) > 1 ? ' · versão ${m['versao']}' : ''}'),
        isThreeLine: true,
        trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
          Text(faixa(toDouble(m['totalMin']), toDouble(m['totalMax'])), style: const TextStyle(fontWeight: FontWeight.w800)),
          const SizedBox(height: 4),
          SeloStatus(st),
        ]),
      ),
    );
  }
}

/// Detalhe do orçamento para o salão: fotos, características, aprovar/recusar, nova versão e agendar.
class DetalheOrcamentoEquipe extends StatelessWidget {
  final String bid, oid;
  final String? profissionalId;
  const DetalheOrcamentoEquipe({super.key, required this.bid, required this.oid, this.profissionalId});

  Future<void> _acao(BuildContext context, Future<void> Function() f, String ok) async {
    try {
      await f();
      if (context.mounted) aviso(context, ok);
    } catch (e) {
      if (context.mounted) aviso(context, '$e');
    }
  }

  Future<void> _status(BuildContext context, String st) async {
    final obs = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(st == 'aprovado' ? 'Aprovar orçamento' : 'Recusar orçamento'),
        content: TextField(controller: obs, maxLines: 3, decoration: rotulo('Mensagem para a cliente (opcional)')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Voltar')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(st == 'aprovado' ? 'Aprovar' : 'Recusar')),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    await _acao(
      context,
      () => orcChamar('orcStatus', {'barbeariaId': bid, 'orcamentoId': oid, 'status': st, if (obs.text.trim().isNotEmpty) 'observacao': obs.text.trim()}),
      st == 'aprovado' ? 'Orçamento aprovado.' : 'Orçamento recusado.',
    );
  }

  Future<void> _observacao(BuildContext context, Map<String, dynamic> m) async {
    final obs = TextEditingController(text: str(m['observacaoSalao']));
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Observações do salão'),
        content: TextField(controller: obs, maxLines: 4, decoration: rotulo('A cliente vê estas observações no orçamento')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Voltar')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Salvar')),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    await _acao(context, () => orcChamar('orcStatus', {'barbeariaId': bid, 'orcamentoId': oid, 'observacao': obs.text.trim()}), 'Observação salva.');
  }

  Future<void> _novaVersao(BuildContext context, Map<String, dynamic> m) async {
    final itens = listaMapas(mapa(m['calculo'])['itens']);
    final mins = [for (final i in itens) TextEditingController(text: toDouble(i['min']).toStringAsFixed(2).replaceAll('.', ','))];
    final maxs = [for (final i in itens) TextEditingController(text: toDouble(i['max']).toStringAsFixed(2).replaceAll('.', ','))];
    final durs = [for (final i in itens) TextEditingController(text: '${toInt(i['duracaoMin'])}')];
    final motivo = TextEditingController();
    var aprovar = true;
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => StatefulBuilder(
        builder: (c, set) => AlertDialog(
          title: const Text('Enviar nova versão'),
          content: SizedBox(
            width: 520,
            child: SingleChildScrollView(
              child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text('A versão atual fica guardada e a cliente vê a nova.', style: TextStyle(color: textoSuave)),
                for (var i = 0; i < itens.length; i++) ...[
                  const SizedBox(height: 12),
                  Text(str(itens[i]['nome']), style: const TextStyle(fontWeight: FontWeight.w700)),
                  const SizedBox(height: 6),
                  Row(children: [
                    Expanded(child: TextField(controller: mins[i], keyboardType: tecladoValor, decoration: rotulo('Mínimo', prefixo: r'R$ '))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: maxs[i], keyboardType: tecladoValor, decoration: rotulo('Máximo', prefixo: r'R$ '))),
                    const SizedBox(width: 8),
                    SizedBox(width: 90, child: TextField(controller: durs[i], keyboardType: TextInputType.number, decoration: rotulo('Min.'))),
                  ]),
                ],
                const SizedBox(height: 12),
                TextField(controller: motivo, maxLines: 2, decoration: rotulo('Motivo (obrigatório)', ajuda: 'Ex.: depois de ver as fotos, o comprimento é extra longo')),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Já enviar como aprovado'),
                  value: aprovar,
                  onChanged: (v) => set(() => aprovar = v),
                ),
              ]),
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Voltar')),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Enviar nova versão')),
          ],
        ),
      ),
    );
    if (ok != true || !context.mounted) return;
    if (motivo.text.trim().isEmpty) return aviso(context, 'Informe o motivo da nova versão.');
    await _acao(
      context,
      () => orcChamar('orcNovaVersao', {
        'barbeariaId': bid,
        'orcamentoId': oid,
        'motivo': motivo.text.trim(),
        'aprovar': aprovar,
        'itens': [
          for (var i = 0; i < itens.length; i++)
            {
              'servicoId': str(itens[i]['servicoId']),
              'min': parseNum(mins[i].text),
              'max': parseNum(maxs[i].text) < parseNum(mins[i].text) ? parseNum(mins[i].text) : parseNum(maxs[i].text),
              'duracaoMin': int.tryParse(durs[i].text.trim()) ?? toInt(itens[i]['duracaoMin']),
            },
        ],
      }),
      'Nova versão enviada à cliente.',
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Orçamento')),
      body: StreamBuilder<DocumentSnapshot<Map<String, dynamic>>>(
        stream: orcCol(bid, 'orcamentos').doc(oid).snapshots(),
        builder: (c, s) {
          if (s.hasError) return ErroTela(s.error);
          if (!s.hasData) return const Center(child: CircularProgressIndicator());
          final m = s.data!.data();
          if (m == null) return const Vazio('Orçamento não encontrado.');
          final st = statusEfetivo(m);
          final podeResponder = st != 'agendado';
          return ListView(padding: paddingFormulario(context), children: [
            _largura(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Card(
                child: ListTile(
                  leading: const CircleAvatar(child: Icon(Icons.person_outline)),
                  title: Text(str(m['clienteNome']), style: const TextStyle(fontWeight: FontWeight.w800)),
                  subtitle: Text([str(m['clienteTelefone']), str(m['clienteEmail'])].where((x) => x.isNotEmpty).join(' · ')),
                  trailing: SeloStatus(st),
                ),
              ),
              Wrap(spacing: 8, runSpacing: 8, children: [
                if (podeResponder && st != 'aprovado')
                  FilledButton.icon(onPressed: () => _status(context, 'aprovado'), icon: const Icon(Icons.check), label: const Text('Aprovar')),
                if (podeResponder && st != 'recusado')
                  OutlinedButton.icon(onPressed: () => _status(context, 'recusado'), icon: const Icon(Icons.close), label: const Text('Recusar')),
                if (podeResponder)
                  OutlinedButton.icon(onPressed: () => _novaVersao(context, m), icon: const Icon(Icons.edit_note), label: const Text('Editar / nova versão')),
                OutlinedButton.icon(onPressed: () => _observacao(context, m), icon: const Icon(Icons.sticky_note_2_outlined), label: const Text('Observações')),
                if (podeResponder && st != 'recusado')
                  FilledButton.tonalIcon(
                    onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(builder: (_) => AgendarOrcamentoPage(bid: bid, oid: oid, orc: m, equipe: true, profissionalFixo: profissionalId)),
                    ),
                    icon: const Icon(Icons.event_available),
                    label: const Text('Converter em agendamento'),
                  ),
              ]),
              const SizedBox(height: 12),
              ResumoOrcamento(bid: bid, orc: m, mostrarFotos: true, oid: oid),
            ])),
          ]);
        },
      ),
    );
  }
}

// =================================================================== SERVIÇOS E TABELA DE PREÇOS

class _Servicos extends StatelessWidget {
  final String bid;
  const _Servicos({required this.bid});

  Future<void> _importarExemplos(BuildContext context, List<Doc> atuais) async {
    final existentes = atuais.map((d) => str(d.data()['nome']).toLowerCase()).toSet();
    final novos = <(String, String)>[];
    servicosExemplo.forEach((grupo, nomes) {
      for (final n in nomes) {
        if (!existentes.contains(n.toLowerCase())) novos.add((grupo, n));
      }
    });
    if (!existentes.contains('avaliação')) novos.add(('Avaliação', 'Avaliação'));
    if (novos.isEmpty) return aviso(context, 'Os serviços de exemplo já estão cadastrados.');
    final ok = await confirmar(
      context,
      'Cadastrar ${novos.length} serviços de cabelo de exemplo (corte, coloração, mechas, tratamentos, química)?\n\n'
      'Eles entram DESATIVADOS e SEM PREÇO: ative cada um depois de preencher os seus valores.',
      ok: 'Cadastrar',
    );
    if (!ok) return;
    final b = db.batch();
    for (final (g, n) in novos) {
      b.set(orcCol(bid, 'servicos').doc(), {
        'nome': n,
        'categoria': 'Cabelos',
        'grupo': g,
        'preco': 0,
        'duracaoMin': 60,
        'ativo': false,
        'descricao': '',
        'consumos': [],
        'exemplo': true,
        'orcamento': {
          'online': false,
          'tipo': n == 'Avaliação' ? 'fixo' : 'tabela',
          'criterios': n == 'Avaliação' ? [] : ['comprimento'],
          'pedir': n == 'Avaliação' ? [] : ['comprimento', 'volume', 'espessura', 'textura', 'condicao'],
          'regras': [],
          'perguntasQuimicas': gruposComQuimica.contains(g),
          'exigeAvaliacao': g == 'Química' || n == 'Correção de cor' || n == 'Decapagem',
        },
      });
    }
    await b.commit();
    if (context.mounted) aviso(context, 'Serviços de exemplo cadastrados (desativados, sem preço).');
  }

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: orcCol(bid, 'servicos').orderBy('nome').snapshots(),
      builder: (c, s) {
        if (s.hasError) return ErroTela(s.error);
        if (!s.hasData) return const Center(child: CircularProgressIndicator());
        final docs = s.data!.docs;
        final porCat = <String, List<Doc>>{};
        for (final d in docs) {
          final cat = str(d.data()['categoria']).isEmpty ? 'Sem categoria' : str(d.data()['categoria']);
          porCat.putIfAbsent(cat, () => []).add(d);
        }
        return ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 40), children: [
          _largura(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text('Defina aqui categoria, foto, tipo de cobrança, tabela de preços, adicionais e compatibilidade de cada serviço. '
                'Os valores são só os que você cadastrar.', style: TextStyle(color: textoSuave)),
            const SizedBox(height: 8),
            Wrap(spacing: 8, runSpacing: 8, children: [
              FilledButton.icon(
                onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => OrcServicoEditor(bid: bid))),
                icon: const Icon(Icons.add),
                label: const Text('Novo serviço'),
              ),
              OutlinedButton.icon(
                onPressed: () => _importarExemplos(context, docs),
                icon: const Icon(Icons.playlist_add),
                label: const Text('Cadastrar serviços de cabelo de exemplo'),
              ),
            ]),
            const SizedBox(height: 8),
            if (docs.isEmpty) const Padding(padding: EdgeInsets.only(top: 30), child: Vazio('Nenhum serviço cadastrado ainda.', icone: Icons.content_cut)),
            for (final e in porCat.entries) ...[
              Secao(e.key),
              for (final d in e.value)
                Builder(builder: (context) {
                  final m = d.data(), o = mapa(m['orcamento']);
                  final foto = bytesB64(str(m['fotoB64']));
                  final tipo = {'fixo': 'Preço fixo', 'faixa': 'Faixa de preço', 'tabela': 'Tabela de preços', 'tempo': 'Por tempo'}[str(o['tipo'])] ?? 'Preço fixo';
                  return Card(
                    child: ListTile(
                      leading: ClipRRect(
                        borderRadius: BorderRadius.circular(12),
                        child: SizedBox(
                          width: 46,
                          height: 46,
                          child: foto != null && foto.isNotEmpty
                              ? Image.memory(foto, fit: BoxFit.cover)
                              : Container(color: superficie2, child: Icon(Icons.content_cut, color: dourado)),
                        ),
                      ),
                      title: Text(str(m['nome'])),
                      subtitle: Text([
                        tipo,
                        if (o['online'] == true) 'orçamento on-line' else 'fora do orçamento on-line',
                        if (o['exigeAvaliacao'] == true) 'precisa avaliação',
                        if (m['ativo'] == false) 'INATIVO',
                      ].join(' · ')),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => OrcServicoEditor(bid: bid, doc: d))),
                    ),
                  );
                }),
            ],
          ])),
        ]);
      },
    );
  }
}

/// Chave de uma célula da tabela: "comprimento=longo|volume=alto" (chaves em ordem).
String chaveCond(Map<String, String> cond) {
  final ks = cond.keys.toList()..sort();
  return ks.map((k) => '$k=${cond[k]}').join('|');
}

Map<String, String> condDaChave(String k) {
  final out = <String, String>{};
  for (final p in k.split('|')) {
    final i = p.indexOf('=');
    if (i > 0) out[p.substring(0, i)] = p.substring(i + 1);
  }
  return out;
}

String _num(num v) => v == v.roundToDouble() ? v.toInt().toString() : v.toStringAsFixed(2).replaceAll('.', ',');

/// "180" → (180,180); "180-220" ou "180 a 220" → (180,220).
(double, double)? lerCelula(String t) {
  final s = t.trim();
  if (s.isEmpty) return null;
  final partes = s.split(RegExp(r'\s*(?:-|–|\ba\b|até)\s*')).where((x) => x.trim().isNotEmpty).toList();
  final a = parseNum(partes.first);
  final b = partes.length > 1 ? parseNum(partes[1]) : a;
  if (a <= 0 && b <= 0) return null;
  return (a, b < a ? a : b);
}

class OrcServicoEditor extends StatefulWidget {
  final String bid;
  final Doc? doc;
  const OrcServicoEditor({super.key, required this.bid, this.doc});
  @override
  State<OrcServicoEditor> createState() => _OrcServicoEditorState();
}

class _OrcServicoEditorState extends State<OrcServicoEditor> {
  late final m = widget.doc?.data() ?? <String, dynamic>{};
  late final o = mapa(m['orcamento']);
  late final _nome = TextEditingController(text: str(m['nome']));
  late final _desc = TextEditingController(text: str(m['descricao']));
  late final _dur = TextEditingController(text: m['duracaoMin'] == null ? '60' : '${toInt(m['duracaoMin'])}');
  late final _intervalo = TextEditingController(text: '${toInt(o['intervaloMin'])}');
  late final _preco = TextEditingController(text: _fmt(m['preco']));
  late final _min = TextEditingController(text: _fmt(o['precoMin']));
  late final _max = TextEditingController(text: _fmt(o['precoMax']));
  late final _hora = TextEditingController(text: _fmt(o['precoHora']));
  final _motivo = TextEditingController();
  late String _categoria = str(m['categoria']).isEmpty ? 'Cabelos' : str(m['categoria']);
  late String _tipo = str(o['tipo']).isEmpty ? 'fixo' : str(o['tipo']);
  late String _foto = str(m['fotoB64']);
  late bool _ativo = m['ativo'] != false;
  late bool _online = o['online'] == true;
  late bool _agendavel = m['agendavel'] != false;
  late bool _avaliacao = o['exigeAvaliacao'] == true;
  late bool _quimica = o['perguntasQuimicas'] == true;
  late bool _multiplo = o['multiplo'] != false;
  late final List<String> _criterios = listaTextos(o['criterios']);
  late final Set<String> _pedir = listaTextos(o['pedir']).toSet();
  late final Set<String> _adicionais = listaTextos(o['adicionais']).toSet();
  late final Set<String> _compat = listaTextos(o['compativeis']).toSet();
  late final Set<String> _incompat = listaTextos(o['incompativeis']).toSet();
  late final Map<String, String> _celulas = {
    for (final r in listaMapas(o['regras']))
      chaveCond(mapa(r['cond']).map((k, v) => MapEntry(k, v.toString()))):
          toDouble(r['precoMax']) > toDouble(r['preco']) ? '${_num(toDouble(r['preco']))}-${_num(toDouble(r['precoMax']))}' : _num(toDouble(r['preco'])),
  };
  final Map<String, String> _camada = {}; // critério extra -> opção mostrada ('' = qualquer)
  bool _salvando = false;

  static String _fmt(dynamic v) => v == null || toDouble(v) == 0 ? '' : toDouble(v).toStringAsFixed(2).replaceAll('.', ',');

  Future<void> _escolherFoto() async {
    final img = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 700, maxHeight: 700, imageQuality: 72);
    if (img == null) return;
    final b = await img.readAsBytes();
    if (b.length > 600000) {
      if (mounted) aviso(context, 'Foto muito grande. Escolha outra.');
      return;
    }
    setState(() => _foto = base64Encode(b));
  }

  List<Map<String, dynamic>> _regras() {
    final out = <Map<String, dynamic>>[];
    for (final e in _celulas.entries) {
      final cond = condDaChave(e.key);
      // só critérios ainda marcados
      if (cond.isEmpty || cond.keys.any((k) => !_criterios.contains(k))) continue;
      final v = lerCelula(e.value);
      if (v == null) continue;
      out.add({'cond': cond, 'preco': v.$1, if (v.$2 > v.$1) 'precoMax': v.$2});
    }
    return out;
  }

  Future<void> _salvar() async {
    if (_nome.text.trim().isEmpty) return aviso(context, 'Informe o nome do serviço.');
    if (_tipo == 'tabela' && _criterios.isEmpty) return aviso(context, 'Escolha pelo menos um critério para a tabela de preços.');
    if (_tipo == 'faixa' && parseNum(_max.text) < parseNum(_min.text)) return aviso(context, 'O preço máximo precisa ser maior ou igual ao mínimo.');
    setState(() => _salvando = true);
    final pedir = {..._pedir, ..._criterios}.toList();
    final dados = <String, dynamic>{
      'nome': _nome.text.trim(),
      'descricao': _desc.text.trim(),
      'categoria': _categoria,
      'fotoB64': _foto,
      'duracaoMin': int.tryParse(_dur.text.trim()) ?? 60,
      'ativo': _ativo,
      'agendavel': _agendavel,
      'preco': _tipo == 'faixa' ? parseNum(_min.text) : parseNum(_preco.text),
      'orcamento': {
        'online': _online,
        'tipo': _tipo,
        'precoMin': parseNum(_min.text),
        'precoMax': parseNum(_max.text),
        'precoHora': parseNum(_hora.text),
        'criterios': _criterios,
        'regras': _tipo == 'tabela' ? _regras() : <Map<String, dynamic>>[],
        'pedir': pedir,
        'adicionais': _adicionais.toList(),
        'compativeis': _compat.toList(),
        'incompativeis': _incompat.toList(),
        'exigeAvaliacao': _avaliacao,
        'perguntasQuimicas': _quimica,
        'multiplo': _multiplo,
        'intervaloMin': int.tryParse(_intervalo.text.trim()) ?? 0,
      },
      'alteradoPor': str(auth.currentUser?.displayName).isNotEmpty ? auth.currentUser!.displayName : str(auth.currentUser?.email),
      'motivoAlteracao': _motivo.text.trim(),
      'exemplo': FieldValue.delete(),
    };
    try {
      if (widget.doc == null) {
        dados.remove('exemplo');
        dados['consumos'] = [];
        await orcCol(widget.bid, 'servicos').add(dados);
      } else {
        await widget.doc!.reference.update(dados);
      }
      if (mounted) Navigator.pop(context);
    } catch (e) {
      if (mounted) aviso(context, 'Não foi possível salvar: $e');
    } finally {
      if (mounted) setState(() => _salvando = false);
    }
  }

  Widget _chipsMulti(String titulo, Map<String, String> ops, Set<String> sel, {String? ajuda}) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SizedBox(height: 10),
          Text(titulo, style: const TextStyle(fontWeight: FontWeight.w700)),
          if (ajuda != null) Text(ajuda, style: TextStyle(color: textoSuave, fontSize: 12.5)),
          const SizedBox(height: 6),
          if (ops.isEmpty) Text('Nada cadastrado ainda.', style: TextStyle(color: textoSuave)),
          Wrap(spacing: 6, runSpacing: 4, children: [
            for (final e in ops.entries)
              FilterChip(
                label: Text(e.value),
                selected: sel.contains(e.key),
                onSelected: (v) => setState(() => v ? sel.add(e.key) : sel.remove(e.key)),
              ),
          ]),
        ],
      );

  Widget _celula(Map<String, String> cond, {double largura = 96}) {
    final k = chaveCond(cond);
    return SizedBox(
      width: largura,
      child: Padding(
        padding: const EdgeInsets.all(3),
        child: TextFormField(
          key: ValueKey('cel$k'),
          initialValue: _celulas[k] ?? '',
          keyboardType: TextInputType.text,
          textAlign: TextAlign.center,
          decoration: const InputDecoration(isDense: true, hintText: '—', contentPadding: EdgeInsets.symmetric(horizontal: 6, vertical: 10)),
          onChanged: (v) => _celulas[k] = v,
        ),
      ),
    );
  }

  Widget _tabela(List<Carac> caracs) {
    final porChave = {for (final c in caracs) c.chave: c};
    final crits = _criterios.where(porChave.containsKey).toList();
    if (crits.isEmpty) return Text('Escolha os critérios acima para montar a tabela.', style: TextStyle(color: textoSuave));
    final linhas = porChave[crits[0]]!;
    Widget cab(String t, {double w = 96}) => SizedBox(
          width: w,
          child: Padding(
            padding: const EdgeInsets.all(4),
            child: Text(t, textAlign: TextAlign.center, maxLines: 2, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
          ),
        );
    final extras = crits.length > 2 ? crits.sublist(2) : <String>[];
    final base = <String, String>{
      for (final x in extras)
        if ((_camada[x] ?? '').isNotEmpty) x: _camada[x]!,
    };
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text('Digite o valor (ex.: 180) ou uma faixa (ex.: 180-220). Célula vazia = a cliente recebe "precisa de avaliação". '
          'A regra mais específica sempre vence a genérica (coluna "Qualquer").', style: TextStyle(color: textoSuave, fontSize: 12.5)),
      for (final x in extras) ...[
        const SizedBox(height: 8),
        Text('Mostrando a tabela para ${porChave[x]!.nome}:', style: const TextStyle(fontWeight: FontWeight.w600)),
        Wrap(spacing: 6, children: [
          ChoiceChip(label: Text('Qualquer ${porChave[x]!.nome.toLowerCase()}'), selected: (_camada[x] ?? '').isEmpty, onSelected: (_) => setState(() => _camada[x] = '')),
          for (final op in porChave[x]!.ativas)
            ChoiceChip(label: Text(op.nome), selected: _camada[x] == op.id, onSelected: (_) => setState(() => _camada[x] = op.id)),
        ]),
      ],
      const SizedBox(height: 8),
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: crits.length == 1
            ? Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                for (final op in linhas.ativas)
                  Row(children: [cab(op.nome, w: 140), _celula({crits[0]: op.id, ...base}, largura: 130)]),
              ])
            : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  cab('${linhas.nome} \\ ${porChave[crits[1]]!.nome}', w: 140),
                  for (final c2 in porChave[crits[1]]!.ativas) cab(c2.nome),
                  cab('Qualquer ${porChave[crits[1]]!.nome.toLowerCase()}'),
                ]),
                for (final op in linhas.ativas)
                  Row(children: [
                    cab(op.nome, w: 140),
                    for (final c2 in porChave[crits[1]]!.ativas) _celula({crits[0]: op.id, crits[1]: c2.id, ...base}),
                    _celula({crits[0]: op.id, ...base}),
                  ]),
              ]),
      ),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.doc == null ? 'Novo serviço' : str(m['nome']))),
      body: StreamBuilder<List<Carac>>(
        stream: caracteristicasDe(widget.bid),
        builder: (c, sc) => StreamBuilder<OrcConfig>(
          stream: orcConfig(widget.bid),
          builder: (c, scfg) => StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
            stream: orcCol(widget.bid, 'orc_adicionais').orderBy('nome').snapshots(),
            builder: (c, sa) => StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
              stream: orcCol(widget.bid, 'servicos').orderBy('nome').snapshots(),
              builder: (c, ss) {
                final caracs = (sc.data ?? caracteristicasPadrao).where((x) => x.ativo).toList();
                final cats = {...(scfg.data ?? const OrcConfig()).categorias, _categoria}.toList();
                final adic = {for (final d in sa.data?.docs ?? <Doc>[]) d.id: str(d.data()['nome'])};
                final outros = {for (final d in ss.data?.docs ?? <Doc>[]) if (d.id != widget.doc?.id) d.id: str(d.data()['nome'])};
                final foto = bytesB64(_foto);
                return ListView(padding: paddingFormulario(context), children: [
                  _largura(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      InkWell(
                        onTap: _escolherFoto,
                        borderRadius: BorderRadius.circular(18),
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(18),
                          child: Container(
                            width: 96,
                            height: 96,
                            color: superficie2,
                            child: foto != null && foto.isNotEmpty
                                ? Image.memory(foto, fit: BoxFit.cover)
                                : Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                                    Icon(Icons.add_a_photo_outlined, color: dourado),
                                    const Text('Foto', style: TextStyle(fontSize: 12)),
                                  ]),
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(children: [
                          TextField(controller: _nome, textCapitalization: TextCapitalization.sentences, decoration: rotulo('Nome do serviço')),
                          espaco,
                          DropdownButtonFormField<String>(
                            initialValue: _categoria,
                            decoration: rotulo('Categoria'),
                            items: [for (final ct in cats) DropdownMenuItem(value: ct, child: Text(ct))],
                            onChanged: (v) => setState(() => _categoria = v ?? _categoria),
                          ),
                        ]),
                      ),
                    ]),
                    if (_foto.isNotEmpty)
                      Align(alignment: Alignment.centerLeft, child: TextButton(onPressed: () => setState(() => _foto = ''), child: const Text('Remover foto'))),
                    espaco,
                    TextField(controller: _desc, maxLines: 3, textCapitalization: TextCapitalization.sentences, decoration: rotulo('Descrição (aparece para a cliente)')),
                    espaco,
                    Row(children: [
                      Expanded(child: TextField(controller: _dur, keyboardType: TextInputType.number, decoration: rotulo('Tempo estimado (min)'))),
                      const SizedBox(width: 10),
                      Expanded(child: TextField(controller: _intervalo, keyboardType: TextInputType.number, decoration: rotulo('Intervalo depois (min)'))),
                    ]),
                    const Secao('Disponibilidade'),
                    SwitchListTile(title: const Text('Ativo'), value: _ativo, onChanged: (v) => setState(() => _ativo = v)),
                    SwitchListTile(
                      title: const Text('Disponível para orçamento on-line'),
                      value: _online,
                      onChanged: (v) => setState(() => _online = v),
                    ),
                    SwitchListTile(
                      title: const Text('Disponível para agendamento direto'),
                      subtitle: const Text('Desligado: a cliente só chega a este serviço pelo orçamento.'),
                      value: _agendavel,
                      onChanged: (v) => setState(() => _agendavel = v),
                    ),
                    SwitchListTile(
                      title: const Text('Precisa de avaliação presencial'),
                      subtitle: const Text('O orçamento sai sempre como ESTIMADO e a cliente pode agendar uma avaliação.'),
                      value: _avaliacao,
                      onChanged: (v) => setState(() => _avaliacao = v),
                    ),
                    SwitchListTile(
                      title: const Text('Perguntar histórico químico'),
                      value: _quimica,
                      onChanged: (v) => setState(() => _quimica = v),
                    ),
                    SwitchListTile(
                      title: const Text('Aceita orçamento junto com outros serviços'),
                      value: _multiplo,
                      onChanged: (v) => setState(() => _multiplo = v),
                    ),
                    const Secao('Tipo de cobrança'),
                    Wrap(spacing: 6, runSpacing: 4, children: [
                      for (final t in const {'fixo': 'Preço fixo', 'faixa': 'Faixa (mínimo e máximo)', 'tabela': 'Tabela por características', 'tempo': 'Por tempo de execução'}.entries)
                        ChoiceChip(label: Text(t.value), selected: _tipo == t.key, onSelected: (_) => setState(() => _tipo = t.key)),
                    ]),
                    espaco,
                    if (_tipo == 'fixo')
                      TextField(controller: _preco, keyboardType: tecladoValor, decoration: rotulo('Preço fechado', prefixo: r'R$ ')),
                    if (_tipo == 'faixa')
                      Row(children: [
                        Expanded(child: TextField(controller: _min, keyboardType: tecladoValor, decoration: rotulo('Preço mínimo', prefixo: r'R$ '))),
                        const SizedBox(width: 10),
                        Expanded(child: TextField(controller: _max, keyboardType: tecladoValor, decoration: rotulo('Preço máximo', prefixo: r'R$ '))),
                      ]),
                    if (_tipo == 'tempo')
                      TextField(
                        controller: _hora,
                        keyboardType: tecladoValor,
                        decoration: rotulo('Valor da hora', prefixo: r'R$ ', ajuda: 'O valor é calculado pelo tempo estimado do serviço.'),
                      ),
                    if (_tipo == 'tabela') ...[
                      TextField(
                        controller: _preco,
                        keyboardType: tecladoValor,
                        decoration: rotulo('Preço "a partir de" para agendamento direto (opcional)', prefixo: r'R$ '),
                      ),
                      const SizedBox(height: 10),
                      const Text('Critérios de precificação (na ordem: linhas, colunas e demais)', style: TextStyle(fontWeight: FontWeight.w700)),
                      const SizedBox(height: 6),
                      Wrap(spacing: 6, runSpacing: 4, children: [
                        for (final cr in caracs)
                          FilterChip(
                            label: Text(_criterios.contains(cr.chave) ? '${_criterios.indexOf(cr.chave) + 1}. ${cr.nome}' : cr.nome),
                            selected: _criterios.contains(cr.chave),
                            onSelected: (v) => setState(() {
                              if (v) {
                                _criterios.add(cr.chave);
                              } else {
                                _criterios.remove(cr.chave);
                              }
                            }),
                          ),
                      ]),
                      const SizedBox(height: 10),
                      _tabela(caracs),
                    ],
                    _chipsMulti('Características que a cliente informa', {for (final cr in caracs) cr.chave: cr.nome}, _pedir,
                        ajuda: 'Os critérios da tabela entram automaticamente.'),
                    _chipsMulti('Adicionais que podem entrar neste serviço', adic, _adicionais,
                        ajuda: adic.isEmpty ? 'Cadastre os adicionais na aba Adicionais.' : null),
                    _chipsMulti('Serviços compatíveis (sugeridos juntos)', outros, _compat),
                    _chipsMulti('Serviços incompatíveis (não podem ir no mesmo orçamento)', outros, _incompat),
                    const SizedBox(height: 14),
                    TextField(controller: _motivo, decoration: rotulo('Motivo da alteração de preço (opcional)', ajuda: 'Fica no histórico de preços.')),
                    const SizedBox(height: 16),
                    FilledButton(onPressed: _salvando ? null : _salvar, child: Text(_salvando ? 'Salvando...' : 'Salvar')),
                  ])),
                ]);
              },
            ),
          ),
        ),
      ),
    );
  }
}

// =================================================================== SIMULADOR VISUAL

class _Simulador extends StatelessWidget {
  final String bid;
  const _Simulador({required this.bid});

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: orcCol(bid, 'orc_caracteristicas').snapshots(),
      builder: (c, s) {
        if (s.hasError) return ErroTela(s.error);
        if (!s.hasData) return const Center(child: CircularProgressIndicator());
        final personalizado = s.data!.docs.isNotEmpty;
        final caracs = personalizado
            ? (s.data!.docs.map((d) => Carac.de(d.id, d.data())).toList()..sort((a, b) => a.ordem.compareTo(b.ordem)))
            : caracteristicasPadrao.toList();
        Future<void> garantir() async {
          if (!personalizado) await gravarBibliotecaPadrao(bid);
        }

        return ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 40), children: [
          _largura(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text('Estas são as opções que a cliente vê no Simulador Visual de Cabelo. As imagens iniciais são fotos de modelos criadas com IA: '
                'se quiser, troque por fotos reais do seu salão (mesmo enquadramento e luz ajudam a cliente a comparar).', style: TextStyle(color: textoSuave)),
            const SizedBox(height: 8),
            Wrap(spacing: 8, children: [
              FilledButton.icon(
                onPressed: () async {
                  await garantir();
                  final nome = TextEditingController();
                  if (!context.mounted) return;
                  final ok = await showDialog<bool>(
                    context: context,
                    builder: (c) => AlertDialog(
                      title: const Text('Nova característica'),
                      content: TextField(controller: nome, autofocus: true, decoration: rotulo('Nome (ex.: Técnica, Formato das unhas)')),
                      actions: [
                        TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Voltar')),
                        FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Criar')),
                      ],
                    ),
                  );
                  if (ok != true || nome.text.trim().isEmpty) return;
                  var chave = nome.text.trim().toLowerCase().replaceAll(RegExp(r'[^a-z0-9]+'), '_').replaceAll(RegExp(r'^_|_$'), '');
                  if (chave.isEmpty || caracs.any((x) => x.chave == chave)) chave = 'c${DateTime.now().millisecondsSinceEpoch}';
                  await orcCol(bid, 'orc_caracteristicas').doc(chave).set(Carac(chave, nome.text.trim(), '', const [], ordem: caracs.length + 1).paraMapa());
                },
                icon: const Icon(Icons.add),
                label: const Text('Nova característica'),
              ),
              if (personalizado)
                OutlinedButton.icon(
                  onPressed: () async {
                    if (!await confirmar(context, 'Voltar à biblioteca padrão? As suas fotos e opções novas serão apagadas.', ok: 'Restaurar')) return;
                    final b = db.batch();
                    for (final d in s.data!.docs) {
                      b.delete(d.reference);
                    }
                    await b.commit();
                  },
                  icon: const Icon(Icons.restore),
                  label: const Text('Restaurar padrão'),
                ),
            ]),
            for (var i = 0; i < caracs.length; i++)
              Card(
                child: ListTile(
                  leading: SizedBox(
                    width: 54,
                    height: 54,
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: caracs[i].opcoes.isEmpty
                          ? Container(color: superficie2, child: const Icon(Icons.spa_outlined))
                          : ImagemOpcao(chave: caracs[i].chave, opcao: caracs[i].opcoes.first, altura: 54),
                    ),
                  ),
                  title: Text('${caracs[i].nome}${caracs[i].ativo ? '' : ' (desativada)'}'),
                  subtitle: Text('${caracs[i].ativas.length} opção(ões)${caracs[i].multi ? ' · várias escolhas' : ''}'),
                  trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                    IconButton(
                      tooltip: 'Subir',
                      icon: const Icon(Icons.arrow_upward),
                      onPressed: i == 0
                          ? null
                          : () async {
                              await garantir();
                              final b = db.batch();
                              b.update(orcCol(bid, 'orc_caracteristicas').doc(caracs[i].chave), {'ordem': i});
                              b.update(orcCol(bid, 'orc_caracteristicas').doc(caracs[i - 1].chave), {'ordem': i + 1});
                              await b.commit();
                            },
                    ),
                    const Icon(Icons.chevron_right),
                  ]),
                  onTap: () async {
                    await garantir();
                    if (context.mounted) Navigator.push(context, MaterialPageRoute(builder: (_) => _EditarCarac(bid: bid, carac: caracs[i])));
                  },
                ),
              ),
          ])),
        ]);
      },
    );
  }
}

class _EditarCarac extends StatefulWidget {
  final String bid;
  final Carac carac;
  const _EditarCarac({required this.bid, required this.carac});
  @override
  State<_EditarCarac> createState() => _EditarCaracState();
}

class _EditarCaracState extends State<_EditarCarac> {
  late final _nome = TextEditingController(text: widget.carac.nome);
  late final _ajuda = TextEditingController(text: widget.carac.ajuda);
  late bool _multi = widget.carac.multi;
  late bool _ativo = widget.carac.ativo;
  late final List<OpcaoCarac> _ops = widget.carac.opcoes.toList();

  Future<void> _foto(int i) async {
    final img = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 520, maxHeight: 620, imageQuality: 70);
    if (img == null) return;
    final b = await img.readAsBytes();
    if (b.length > 350000) {
      if (mounted) aviso(context, 'Foto muito grande. Escolha uma menor.');
      return;
    }
    setState(() => _ops[i] = _ops[i].copia(imagemB64: base64Encode(b)));
  }

  Future<void> _editarOpcao(int? i) async {
    final nome = TextEditingController(text: i == null ? '' : _ops[i].nome);
    final desc = TextEditingController(text: i == null ? '' : _ops[i].descricao);
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(i == null ? 'Nova opção' : 'Editar opção'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: nome, autofocus: true, decoration: rotulo('Nome')),
          espaco,
          TextField(controller: desc, maxLines: 2, decoration: rotulo('Descrição')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Voltar')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('OK')),
        ],
      ),
    );
    if (ok != true || nome.text.trim().isEmpty) return;
    setState(() {
      if (i == null) {
        var id = nome.text.trim().toLowerCase().replaceAll(RegExp(r'[^a-z0-9]+'), '_').replaceAll(RegExp(r'^_|_$'), '');
        if (id.isEmpty || _ops.any((o) => o.id == id)) id = 'o${DateTime.now().millisecondsSinceEpoch}';
        _ops.add(OpcaoCarac(id, nome.text.trim(), desc.text.trim()));
      } else {
        _ops[i] = _ops[i].copia(nome: nome.text.trim(), descricao: desc.text.trim());
      }
    });
  }

  Future<void> _salvar() async {
    final c = Carac(widget.carac.chave, _nome.text.trim().isEmpty ? widget.carac.nome : _nome.text.trim(), _ajuda.text.trim(), _ops,
        multi: _multi, ativo: _ativo, ordem: widget.carac.ordem);
    try {
      await orcCol(widget.bid, 'orc_caracteristicas').doc(widget.carac.chave).set(c.paraMapa());
      if (mounted) Navigator.pop(context);
    } catch (e) {
      if (mounted) aviso(context, 'Não foi possível salvar (fotos muito grandes?): $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final padrao = caracteristicasPadrao.any((c) => c.chave == widget.carac.chave);
    return Scaffold(
      appBar: AppBar(title: Text(widget.carac.nome), actions: [
        if (!padrao)
          IconButton(
            tooltip: 'Excluir característica',
            icon: const Icon(Icons.delete_outline),
            onPressed: () async {
              if (!await confirmar(context, 'Excluir "${widget.carac.nome}"? Tabelas de preço que usam este critério passam a pedir avaliação.', ok: 'Excluir')) return;
              await orcCol(widget.bid, 'orc_caracteristicas').doc(widget.carac.chave).delete();
              if (context.mounted) Navigator.pop(context);
            },
          ),
      ]),
      body: ListView(padding: paddingFormulario(context), children: [
        _largura(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          TextField(controller: _nome, decoration: rotulo('Nome')),
          espaco,
          TextField(controller: _ajuda, maxLines: 2, decoration: rotulo('Dica para a cliente')),
          SwitchListTile(title: const Text('A cliente pode marcar mais de uma'), value: _multi, onChanged: (v) => setState(() => _multi = v)),
          SwitchListTile(title: const Text('Ativa'), value: _ativo, onChanged: (v) => setState(() => _ativo = v)),
          const Secao('Opções'),
          for (var i = 0; i < _ops.length; i++)
            Card(
              child: Padding(
                padding: const EdgeInsets.all(8),
                child: Row(children: [
                  SizedBox(
                    width: 74,
                    child: ClipRRect(borderRadius: BorderRadius.circular(12), child: ImagemOpcao(chave: widget.carac.chave, opcao: _ops[i], altura: 88)),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${_ops[i].nome}${_ops[i].ativo ? '' : ' (desativada)'}', style: const TextStyle(fontWeight: FontWeight.w700)),
                      Text(_ops[i].descricao, style: TextStyle(color: textoSuave, fontSize: 12.5)),
                      Wrap(spacing: 0, children: [
                        TextButton(onPressed: () => _foto(i), child: Text(_ops[i].imagemB64.isEmpty ? 'Usar foto' : 'Trocar foto')),
                        if (_ops[i].imagemB64.isNotEmpty)
                          TextButton(onPressed: () => setState(() => _ops[i] = _ops[i].copia(imagemB64: '')), child: const Text('Tirar foto')),
                        TextButton(onPressed: () => _editarOpcao(i), child: const Text('Editar')),
                        TextButton(
                          onPressed: () => setState(() => _ops[i] = _ops[i].copia(ativo: !_ops[i].ativo)),
                          child: Text(_ops[i].ativo ? 'Desativar' : 'Ativar'),
                        ),
                      ]),
                    ]),
                  ),
                  Column(children: [
                    IconButton(
                      icon: const Icon(Icons.arrow_upward),
                      onPressed: i == 0 ? null : () => setState(() => _ops.insert(i - 1, _ops.removeAt(i))),
                    ),
                    IconButton(
                      icon: const Icon(Icons.arrow_downward),
                      onPressed: i == _ops.length - 1 ? null : () => setState(() => _ops.insert(i + 1, _ops.removeAt(i))),
                    ),
                  ]),
                ]),
              ),
            ),
          TextButton.icon(onPressed: () => _editarOpcao(null), icon: const Icon(Icons.add), label: const Text('Nova opção')),
          const SizedBox(height: 16),
          FilledButton(onPressed: _salvar, child: const Text('Salvar')),
        ])),
      ]),
    );
  }
}

// =================================================================== ADICIONAIS

class _Adicionais extends StatelessWidget {
  final String bid;
  const _Adicionais({required this.bid});

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: orcCol(bid, 'orc_adicionais').orderBy('nome').snapshots(),
      builder: (c, s) {
        if (s.hasError) return ErroTela(s.error);
        if (!s.hasData) return const Center(child: CircularProgressIndicator());
        final docs = s.data!.docs;
        return ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 40), children: [
          _largura(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text('Custos complementares: excesso de volume, tonalização, produto extra... Ligue cada adicional aos serviços em '
                '"Serviços e preços". Um adicional compartilhado é cobrado uma vez só, mesmo que vários serviços o usem.',
                style: TextStyle(color: textoSuave)),
            const SizedBox(height: 8),
            Wrap(spacing: 8, runSpacing: 8, children: [
              FilledButton.icon(
                onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => _AdicionalForm(bid: bid))),
                icon: const Icon(Icons.add),
                label: const Text('Novo adicional'),
              ),
              OutlinedButton.icon(
                onPressed: () async {
                  final existentes = docs.map((d) => str(d.data()['nome']).toLowerCase()).toSet();
                  final novos = adicionaisSugeridos.where((n) => !existentes.contains(n.toLowerCase())).toList();
                  if (novos.isEmpty) return aviso(context, 'As sugestões já estão cadastradas.');
                  if (!await confirmar(context, 'Cadastrar ${novos.length} adicionais sugeridos? Entram desativados e sem valor, para você preencher.', ok: 'Cadastrar')) return;
                  final b = db.batch();
                  for (final n in novos) {
                    b.set(orcCol(bid, 'orc_adicionais').doc(), {
                      'nome': n, 'cobranca': 'fixo', 'valor': 0, 'aplicacao': 'cliente', 'compartilhado': true, 'ativo': false, 'quando': {},
                    });
                  }
                  await b.commit();
                },
                icon: const Icon(Icons.playlist_add),
                label: const Text('Cadastrar sugestões'),
              ),
            ]),
            if (docs.isEmpty) const Padding(padding: EdgeInsets.only(top: 30), child: Vazio('Nenhum adicional ainda.', icone: Icons.add_box_outlined)),
            for (final d in docs)
              Card(
                child: ListTile(
                  title: Text('${d.data()['nome']}${d.data()['ativo'] == false ? ' (desativado)' : ''}'),
                  subtitle: Text(_resumoAdicional(d.data())),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => _AdicionalForm(bid: bid, doc: d))),
                ),
              ),
          ])),
        ]);
      },
    );
  }
}

String _resumoAdicional(Map<String, dynamic> m) {
  final cob = switch (str(m['cobranca'])) {
    'percentual' => '${_num(toDouble(m['pct']))}% sobre o serviço',
    'porQtd' => '${brl(toDouble(m['valor']))} por unidade',
    'porCriterio' => 'valor conforme ${m['criterio']}',
    _ => brl(toDouble(m['valor'])),
  };
  final ap = {'automatico': 'automático', 'cliente': 'a cliente escolhe', 'avaliacao': 'após avaliação'}[str(m['aplicacao'])] ?? '';
  return '$cob · $ap${m['compartilhado'] == false ? ' · por serviço' : ''}';
}

class _AdicionalForm extends StatefulWidget {
  final String bid;
  final Doc? doc;
  const _AdicionalForm({required this.bid, this.doc});
  @override
  State<_AdicionalForm> createState() => _AdicionalFormState();
}

class _AdicionalFormState extends State<_AdicionalForm> {
  late final m = widget.doc?.data() ?? <String, dynamic>{};
  late final _nome = TextEditingController(text: str(m['nome']));
  late final _valor = TextEditingController(text: toDouble(m['valor']) == 0 ? '' : _num(toDouble(m['valor'])));
  late final _pct = TextEditingController(text: toDouble(m['pct']) == 0 ? '' : _num(toDouble(m['pct'])));
  late String _cobranca = str(m['cobranca']).isEmpty ? 'fixo' : str(m['cobranca']);
  late String _aplicacao = str(m['aplicacao']).isEmpty ? 'cliente' : str(m['aplicacao']);
  late String _criterio = str(m['criterio']).isEmpty ? 'comprimento' : str(m['criterio']);
  late bool _compartilhado = m['compartilhado'] != false;
  late bool _ativo = m['ativo'] != false;
  late final Map<String, String> _valores = mapa(m['valores']).map((k, v) => MapEntry(k, _num(toDouble(v))));
  late final Map<String, Set<String>> _quando = mapa(m['quando']).map((k, v) => MapEntry(k, listaTextos(v).toSet()));
  final _motivo = TextEditingController();

  Future<void> _salvar() async {
    if (_nome.text.trim().isEmpty) return aviso(context, 'Informe o nome.');
    if (_aplicacao == 'automatico' && _quando.values.every((s) => s.isEmpty)) {
      return aviso(context, 'Adicional automático: marque quando ele entra (ex.: Volume alto).');
    }
    final dados = {
      'nome': _nome.text.trim(),
      'cobranca': _cobranca,
      'valor': parseNum(_valor.text),
      'pct': parseNum(_pct.text),
      'criterio': _criterio,
      'valores': {for (final e in _valores.entries) if (parseNum(e.value) > 0) e.key: parseNum(e.value)},
      'aplicacao': _aplicacao,
      'quando': {for (final e in _quando.entries) if (e.value.isNotEmpty) e.key: e.value.toList()},
      'compartilhado': _compartilhado,
      'ativo': _ativo,
      'alteradoPor': str(auth.currentUser?.displayName).isNotEmpty ? auth.currentUser!.displayName : str(auth.currentUser?.email),
      'motivoAlteracao': _motivo.text.trim(),
    };
    if (widget.doc == null) {
      await orcCol(widget.bid, 'orc_adicionais').add(dados);
    } else {
      await widget.doc!.reference.set(dados);
    }
    if (mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.doc == null ? 'Novo adicional' : 'Editar adicional'), actions: [
        if (widget.doc != null)
          IconButton(
            icon: const Icon(Icons.delete_outline),
            onPressed: () async {
              if (!await confirmar(context, 'Excluir este adicional? Orçamentos já feitos não mudam.', ok: 'Excluir')) return;
              await widget.doc!.reference.delete();
              if (context.mounted) Navigator.pop(context);
            },
          ),
      ]),
      body: StreamBuilder<List<Carac>>(
        stream: caracteristicasDe(widget.bid),
        builder: (c, s) {
          final caracs = (s.data ?? caracteristicasPadrao).where((x) => x.ativo).toList();
          final crit = caracs.where((x) => x.chave == _criterio).firstOrNull ?? (caracs.isEmpty ? null : caracs.first);
          return ListView(padding: paddingFormulario(context), children: [
            _largura(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              TextField(controller: _nome, textCapitalization: TextCapitalization.sentences, decoration: rotulo('Nome')),
              const Secao('Como cobra'),
              Wrap(spacing: 6, runSpacing: 4, children: [
                for (final t in const {'fixo': 'Valor fixo', 'percentual': 'Percentual', 'porQtd': 'Por quantidade', 'porCriterio': 'Por comprimento, volume...'}.entries)
                  ChoiceChip(label: Text(t.value), selected: _cobranca == t.key, onSelected: (_) => setState(() => _cobranca = t.key)),
              ]),
              espaco,
              if (_cobranca == 'fixo') TextField(controller: _valor, keyboardType: tecladoValor, decoration: rotulo('Valor', prefixo: r'R$ ')),
              if (_cobranca == 'porQtd')
                TextField(controller: _valor, keyboardType: tecladoValor, decoration: rotulo('Valor por unidade (ex.: por tubo, por ampola)', prefixo: r'R$ ')),
              if (_cobranca == 'percentual')
                TextField(controller: _pct, keyboardType: tecladoValor, decoration: rotulo('Percentual sobre o valor do(s) serviço(s)', prefixo: '% ')),
              if (_cobranca == 'porCriterio' && crit != null) ...[
                DropdownButtonFormField<String>(
                  initialValue: crit.chave,
                  decoration: rotulo('Valor conforme'),
                  items: [for (final x in caracs) DropdownMenuItem(value: x.chave, child: Text(x.nome))],
                  onChanged: (v) => setState(() => _criterio = v ?? _criterio),
                ),
                for (final op in crit.ativas)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: TextFormField(
                      key: ValueKey('v${crit.chave}${op.id}'),
                      initialValue: _valores[op.id] ?? '',
                      keyboardType: tecladoValor,
                      decoration: rotulo(op.nome, prefixo: r'R$ '),
                      onChanged: (v) => _valores[op.id] = v,
                    ),
                  ),
              ],
              const Secao('Quando entra'),
              Wrap(spacing: 6, runSpacing: 4, children: [
                for (final t in const {'automatico': 'Automático', 'cliente': 'A cliente escolhe', 'avaliacao': 'Após avaliação profissional'}.entries)
                  ChoiceChip(label: Text(t.value), selected: _aplicacao == t.key, onSelected: (_) => setState(() => _aplicacao = t.key)),
              ]),
              if (_aplicacao == 'avaliacao')
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text('Entra só no valor máximo e deixa o orçamento ESTIMADO (pode ou não ser cobrado depois da avaliação).',
                      style: TextStyle(color: textoSuave, fontSize: 12.5)),
                ),
              if (_aplicacao == 'automatico') ...[
                const SizedBox(height: 6),
                Text('Entra sozinho quando a cliente marca TODAS as condições abaixo (em cada característica, qualquer uma das opções marcadas). '
                    'Use mais de uma característica para cobrar por combinação.', style: TextStyle(color: textoSuave, fontSize: 12.5)),
                for (final x in caracs) ...[
                  const SizedBox(height: 8),
                  Text(x.nome, style: const TextStyle(fontWeight: FontWeight.w600)),
                  Wrap(spacing: 6, children: [
                    for (final op in x.ativas)
                      FilterChip(
                        label: Text(op.nome),
                        selected: _quando[x.chave]?.contains(op.id) == true,
                        onSelected: (v) => setState(() {
                          final set = _quando.putIfAbsent(x.chave, () => <String>{});
                          v ? set.add(op.id) : set.remove(op.id);
                        }),
                      ),
                  ]),
                ],
              ],
              SwitchListTile(
                title: const Text('Compartilhado entre serviços (cobra uma vez só)'),
                value: _compartilhado,
                onChanged: (v) => setState(() => _compartilhado = v),
              ),
              SwitchListTile(title: const Text('Ativo'), value: _ativo, onChanged: (v) => setState(() => _ativo = v)),
              TextField(controller: _motivo, decoration: rotulo('Motivo da alteração (opcional)')),
              const SizedBox(height: 16),
              FilledButton(onPressed: _salvar, child: const Text('Salvar')),
            ])),
          ]);
        },
      ),
    );
  }
}

// =================================================================== MODELOS PRONTOS

class _Modelos extends StatelessWidget {
  final String bid;
  const _Modelos({required this.bid});

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: orcCol(bid, 'orc_modelos').orderBy('nome').snapshots(),
      builder: (c, s) {
        if (s.hasError) return ErroTela(s.error);
        if (!s.hasData) return const Center(child: CircularProgressIndicator());
        final docs = s.data!.docs;
        return ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 40), children: [
          _largura(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text('Combinações prontas de serviços que a cliente escolhe com um toque (ela também pode montar o próprio orçamento).',
                style: TextStyle(color: textoSuave)),
            const SizedBox(height: 8),
            Wrap(spacing: 8, runSpacing: 8, children: [
              FilledButton.icon(
                onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => _ModeloForm(bid: bid))),
                icon: const Icon(Icons.add),
                label: const Text('Novo modelo'),
              ),
              OutlinedButton.icon(
                onPressed: () async {
                  final servs = (await orcCol(bid, 'servicos').get()).docs;
                  final porNome = {for (final d in servs) str(d.data()['nome']).toLowerCase(): d.id};
                  final existentes = docs.map((d) => str(d.data()['nome']).toLowerCase()).toSet();
                  final novos = modelosSugeridos.entries.where((e) => !existentes.contains(e.key.toLowerCase())).toList();
                  if (novos.isEmpty) {
                    if (context.mounted) aviso(context, 'Os modelos sugeridos já existem.');
                    return;
                  }
                  if (!context.mounted) return;
                  if (!await confirmar(context, 'Criar ${novos.length} modelos sugeridos (Mechas, Morena iluminada, Coloração, Progressiva, Tratamento)? '
                      'Eles usam os serviços com o mesmo nome e entram desativados para você revisar.', ok: 'Criar')) return;
                  final b = db.batch();
                  for (final e in novos) {
                    final ids = [for (final n in e.value) if (porNome[n.toLowerCase()] != null) porNome[n.toLowerCase()]!];
                    b.set(orcCol(bid, 'orc_modelos').doc(), {'nome': e.key, 'descricao': e.value.join(' + '), 'servicoIds': ids, 'ativo': false});
                  }
                  await b.commit();
                },
                icon: const Icon(Icons.auto_awesome),
                label: const Text('Criar modelos sugeridos'),
              ),
            ]),
            if (docs.isEmpty) const Padding(padding: EdgeInsets.only(top: 30), child: Vazio('Nenhum modelo ainda.', icone: Icons.dashboard_customize_outlined)),
            for (final d in docs)
              Card(
                child: ListTile(
                  title: Text('${d.data()['nome']}${d.data()['ativo'] == false ? ' (desativado)' : ''}'),
                  subtitle: Text('${listaTextos(d.data()['servicoIds']).length} serviço(s) · ${str(d.data()['descricao'])}', maxLines: 2, overflow: TextOverflow.ellipsis),
                  trailing: PopupMenuButton<String>(
                    onSelected: (v) async {
                      if (v == 'editar') {
                        Navigator.push(context, MaterialPageRoute(builder: (_) => _ModeloForm(bid: bid, doc: d)));
                      } else if (v == 'duplicar') {
                        await orcCol(bid, 'orc_modelos').add({...d.data(), 'nome': '${d.data()['nome']} (cópia)', 'ativo': false});
                      } else if (v == 'ativar') {
                        await d.reference.update({'ativo': d.data()['ativo'] == false});
                      } else if (v == 'excluir') {
                        if (await confirmar(context, 'Excluir o modelo "${d.data()['nome']}"?', ok: 'Excluir')) await d.reference.delete();
                      }
                    },
                    itemBuilder: (_) => [
                      const PopupMenuItem(value: 'editar', child: Text('Editar')),
                      const PopupMenuItem(value: 'duplicar', child: Text('Duplicar')),
                      PopupMenuItem(value: 'ativar', child: Text(d.data()['ativo'] == false ? 'Ativar' : 'Desativar')),
                      const PopupMenuItem(value: 'excluir', child: Text('Excluir')),
                    ],
                  ),
                  onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => _ModeloForm(bid: bid, doc: d))),
                ),
              ),
          ])),
        ]);
      },
    );
  }
}

class _ModeloForm extends StatefulWidget {
  final String bid;
  final Doc? doc;
  const _ModeloForm({required this.bid, this.doc});
  @override
  State<_ModeloForm> createState() => _ModeloFormState();
}

class _ModeloFormState extends State<_ModeloForm> {
  late final m = widget.doc?.data() ?? <String, dynamic>{};
  late final _nome = TextEditingController(text: str(m['nome']));
  late final _desc = TextEditingController(text: str(m['descricao']));
  late final List<String> _ids = listaTextos(m['servicoIds']);
  late bool _ativo = m['ativo'] != false;

  Future<void> _salvar() async {
    if (_nome.text.trim().isEmpty) return aviso(context, 'Informe o nome do modelo.');
    if (_ids.isEmpty) return aviso(context, 'Escolha pelo menos um serviço.');
    final dados = {'nome': _nome.text.trim(), 'descricao': _desc.text.trim(), 'servicoIds': _ids, 'ativo': _ativo};
    if (widget.doc == null) {
      await orcCol(widget.bid, 'orc_modelos').add(dados);
    } else {
      await widget.doc!.reference.update(dados);
    }
    if (mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.doc == null ? 'Novo modelo' : 'Editar modelo')),
      body: StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
        stream: orcCol(widget.bid, 'servicos').orderBy('nome').snapshots(),
        builder: (c, s) {
          final servs = s.data?.docs ?? <Doc>[];
          final nome = {for (final d in servs) d.id: str(d.data()['nome'])};
          return ListView(padding: paddingFormulario(context), children: [
            _largura(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              TextField(controller: _nome, textCapitalization: TextCapitalization.sentences, decoration: rotulo('Nome do modelo')),
              espaco,
              TextField(controller: _desc, maxLines: 2, decoration: rotulo('Descrição para a cliente')),
              SwitchListTile(title: const Text('Ativo (aparece para a cliente)'), value: _ativo, onChanged: (v) => setState(() => _ativo = v)),
              const Secao('Serviços do modelo (na ordem)'),
              for (var i = 0; i < _ids.length; i++)
                ListTile(
                  dense: true,
                  leading: Text('${i + 1}.'),
                  title: Text(nome[_ids[i]] ?? 'Serviço removido'),
                  trailing: IconButton(icon: const Icon(Icons.close), onPressed: () => setState(() => _ids.removeAt(i))),
                ),
              const SizedBox(height: 6),
              Wrap(spacing: 6, runSpacing: 4, children: [
                for (final d in servs.where((d) => !_ids.contains(d.id)))
                  ActionChip(avatar: const Icon(Icons.add, size: 16), label: Text(str(d.data()['nome'])), onPressed: () => setState(() => _ids.add(d.id))),
              ]),
              const SizedBox(height: 16),
              FilledButton(onPressed: _salvar, child: const Text('Salvar')),
            ])),
          ]);
        },
      ),
    );
  }
}

// =================================================================== CONFIGURAÇÕES

class _Config extends StatefulWidget {
  final String bid;
  const _Config({required this.bid});
  @override
  State<_Config> createState() => _ConfigState();
}

class _ConfigState extends State<_Config> {
  Map<String, dynamic>? _m;
  final _validade = TextEditingController();
  final _desconto = TextEditingController();
  final _avaliacao = TextEditingController();
  List<String> _cats = categoriasPadrao.toList();

  @override
  void initState() {
    super.initState();
    orcCol(widget.bid, 'orc_config').doc('geral').get().then((d) {
      if (!mounted) return;
      final c = OrcConfig.de(d.data());
      setState(() {
        _m = {
          'ativo': c.ativo,
          'exigeAprovacao': c.exigeAprovacao,
          'agendamentoImediato': c.agendamentoImediato,
          'fotosObrigatorias': c.fotosObrigatorias,
          'desejadoObrigatorio': c.desejadoObrigatorio,
          'multiplo': c.multiplo,
        };
        _validade.text = '${c.validadeDias}';
        _desconto.text = c.descontoCombinadoPct == 0 ? '' : _num(c.descontoCombinadoPct);
        _avaliacao.text = '${c.avaliacaoMin}';
        _cats = c.categorias.toList();
      });
    }).catchError((Object e) {
      if (mounted) aviso(context, 'Não foi possível carregar: $e');
    });
  }

  Future<void> _salvar() async {
    final pct = parseNum(_desconto.text);
    if (pct < 0 || pct > 50) return aviso(context, 'O desconto vai de 0 a 50%.');
    try {
      await orcCol(widget.bid, 'orc_config').doc('geral').set({
        ..._m!,
        'validadeDias': (int.tryParse(_validade.text.trim()) ?? 7).clamp(1, 90),
        'descontoCombinadoPct': pct,
        'avaliacaoMin': (int.tryParse(_avaliacao.text.trim()) ?? 30).clamp(10, 240),
        'categorias': _cats,
      }, SetOptions(merge: true));
      if (mounted) aviso(context, 'Configurações salvas.');
    } catch (e) {
      if (mounted) aviso(context, 'Não foi possível salvar: $e');
    }
  }

  Widget _sw(String k, String t, [String? sub]) => SwitchListTile(
        title: Text(t),
        subtitle: sub == null ? null : Text(sub),
        value: _m![k] == true,
        onChanged: (v) => setState(() => _m![k] = v),
      );

  @override
  Widget build(BuildContext context) {
    if (_m == null) return const Center(child: CircularProgressIndicator());
    return ListView(padding: paddingFormulario(context), children: [
      _largura(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _sw('ativo', 'Orçamento on-line ativado', 'Mostra o botão "Faça seu orçamento" no app das suas clientes.'),
        _sw('exigeAprovacao', 'Revisar antes de valer', 'Desligado: orçamentos FECHADOS já saem aprovados.'),
        _sw('agendamentoImediato', 'Permitir agendar antes da aprovação', 'Desligado: a cliente agenda só depois que você aprovar.'),
        _sw('multiplo', 'Aceitar vários serviços no mesmo orçamento'),
        _sw('fotosObrigatorias', 'Fotos do cabelo obrigatórias'),
        _sw('desejadoObrigatorio', 'Descrição do resultado desejado obrigatória'),
        espaco,
        Row(children: [
          Expanded(child: TextField(controller: _validade, keyboardType: TextInputType.number, decoration: rotulo('Validade (dias)'))),
          const SizedBox(width: 10),
          Expanded(child: TextField(controller: _desconto, keyboardType: tecladoValor, decoration: rotulo('Desconto para 2+ serviços (%)'))),
          const SizedBox(width: 10),
          Expanded(child: TextField(controller: _avaliacao, keyboardType: TextInputType.number, decoration: rotulo('Duração da avaliação (min)'))),
        ]),
        const Secao('Categorias de serviço'),
        Wrap(spacing: 6, runSpacing: 4, children: [
          for (final c in _cats) InputChip(label: Text(c), onDeleted: () => setState(() => _cats.remove(c))),
          ActionChip(
            avatar: const Icon(Icons.add, size: 16),
            label: const Text('Nova categoria'),
            onPressed: () async {
              final t = TextEditingController();
              final ok = await showDialog<bool>(
                context: context,
                builder: (c) => AlertDialog(
                  title: const Text('Nova categoria'),
                  content: TextField(controller: t, autofocus: true, textCapitalization: TextCapitalization.sentences, decoration: rotulo('Nome')),
                  actions: [
                    TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Voltar')),
                    FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Adicionar')),
                  ],
                ),
              );
              if (ok == true && t.text.trim().isNotEmpty && !_cats.contains(t.text.trim())) setState(() => _cats.add(t.text.trim()));
            },
          ),
        ]),
        const SizedBox(height: 18),
        FilledButton(onPressed: _salvar, child: const Text('Salvar configurações')),
      ])),
    ]);
  }
}

// =================================================================== HISTÓRICO DE PREÇOS

class _Historico extends StatelessWidget {
  final String bid;
  const _Historico({required this.bid});

  String _valor(dynamic v) {
    final m = mapa(v);
    if (m.isEmpty) return '—';
    final o = mapa(m['orcamento']);
    if (o.isNotEmpty) {
      final tipo = str(o['tipo']);
      if (tipo == 'faixa') return 'faixa ${faixa(toDouble(o['precoMin']), toDouble(o['precoMax']))}';
      if (tipo == 'tempo') return '${brl(toDouble(o['precoHora']))}/hora';
      if (tipo == 'tabela') return 'tabela com ${listaMapas(o['regras']).length} valor(es)';
    }
    if (m['cobranca'] == 'percentual') return '${_num(toDouble(m['pct']))}%';
    return brl(toDouble(m['preco'] ?? m['valor']));
  }

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: orcCol(bid, 'orc_historico').orderBy('em', descending: true).limit(300).snapshots(),
      builder: (c, s) {
        if (s.hasError) return ErroTela(s.error);
        if (!s.hasData) return const Center(child: CircularProgressIndicator());
        final docs = s.data!.docs;
        if (docs.isEmpty) {
          return const Vazio('Toda alteração de preço de serviços e adicionais fica registrada aqui. Orçamentos já emitidos guardam os valores da época.',
              icone: Icons.history);
        }
        return ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 40), children: [
          _largura(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (final d in docs)
              Card(
                child: ListTile(
                  leading: Icon(d.data()['tipo'] == 'adicional' ? Icons.add_box_outlined : Icons.content_cut),
                  title: Text(str(d.data()['nome'])),
                  subtitle: Text('${_valor(d.data()['anterior'])} → ${_valor(d.data()['novo'])}\n'
                      '${toDate(d.data()['em']) == null ? '' : fmtDataHora(toDate(d.data()['em'])!)}'
                      '${str(d.data()['responsavel']).isEmpty ? '' : ' · ${d.data()['responsavel']}'}'
                      '${str(d.data()['motivo']).isEmpty ? '' : '\nMotivo: ${d.data()['motivo']}'}'),
                  isThreeLine: true,
                ),
              ),
          ])),
        ]);
      },
    );
  }
}

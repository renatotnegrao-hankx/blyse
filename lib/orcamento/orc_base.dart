// Orçamento Inteligente + Simulador Visual de Cabelo — base comum (dados padrão, modelos e utilidades).
//
// Os preços NUNCA ficam no código: cada salão cadastra os próprios valores. Aqui ficam só os nomes
// sugeridos (categorias, serviços de exemplo sem preço, opções do simulador) que a profissional edita.
import 'dart:convert';
import 'dart:math' as math;
import 'dart:typed_data';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../core/config.dart';
import '../core/util.dart';

FirebaseFunctions get _fn => FirebaseFunctions.instanceFor(region: 'southamerica-east1');

/// Chama uma função do servidor do orçamento e devolve o resultado (ou lança a mensagem de erro em português).
Future<Map<String, dynamic>> orcChamar(String nome, Map<String, dynamic> dados) async {
  try {
    final r = await _fn.httpsCallable(nome, options: HttpsCallableOptions(timeout: const Duration(seconds: 40))).call(dados);
    final v = r.data;
    return v is Map ? Map<String, dynamic>.from(_profundo(v) as Map) : <String, dynamic>{};
  } on FirebaseFunctionsException catch (e) {
    if (e.code == 'not-found' && (e.message ?? '').toLowerCase() == 'not found') {
      throw 'O servidor do orçamento ainda está sendo publicado. Tente novamente em alguns minutos.';
    }
    throw e.message ?? 'Não foi possível falar com o servidor agora.';
  }
}

dynamic _profundo(dynamic v) {
  if (v is Map) return {for (final e in v.entries) e.key.toString(): _profundo(e.value)};
  if (v is List) return v.map(_profundo).toList();
  return v;
}

CollectionReference<Map<String, dynamic>> orcCol(String bid, String nome) => db.collection('barbearias').doc(bid).collection(nome);

Map<String, dynamic> mapa(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> listaMapas(dynamic v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];
List<String> listaTextos(dynamic v) => v is List ? v.map((e) => e.toString()).toList() : <String>[];

// ------------------------------------------------------------------ configuração do módulo

class OrcConfig {
  final bool ativo, exigeAprovacao, agendamentoImediato, fotosObrigatorias, desejadoObrigatorio, multiplo;
  final int validadeDias, avaliacaoMin;
  final double descontoCombinadoPct;
  final List<String> categorias;
  const OrcConfig({
    this.ativo = false,
    this.exigeAprovacao = true,
    this.agendamentoImediato = true,
    this.fotosObrigatorias = false,
    this.desejadoObrigatorio = false,
    this.multiplo = true,
    this.validadeDias = 7,
    this.avaliacaoMin = 30,
    this.descontoCombinadoPct = 0,
    this.categorias = categoriasPadrao,
  });
  factory OrcConfig.de(Map<String, dynamic>? m) {
    if (m == null) return const OrcConfig();
    final cats = listaTextos(m['categorias']);
    return OrcConfig(
      ativo: m['ativo'] == true,
      exigeAprovacao: m['exigeAprovacao'] != false,
      agendamentoImediato: m['agendamentoImediato'] != false,
      fotosObrigatorias: m['fotosObrigatorias'] == true,
      desejadoObrigatorio: m['desejadoObrigatorio'] == true,
      multiplo: m['multiplo'] != false,
      validadeDias: toInt(m['validadeDias']) <= 0 ? 7 : toInt(m['validadeDias']),
      avaliacaoMin: toInt(m['avaliacaoMin']) <= 0 ? 30 : toInt(m['avaliacaoMin']),
      descontoCombinadoPct: toDouble(m['descontoCombinadoPct']),
      categorias: cats.isEmpty ? categoriasPadrao : cats,
    );
  }
}

Stream<OrcConfig> orcConfig(String bid) => orcCol(bid, 'orc_config').doc('geral').snapshots().map((d) => OrcConfig.de(d.data()));

const categoriasPadrao = <String>[
  'Cabelos', 'Unhas', 'Sobrancelhas', 'Cílios', 'Maquiagem', 'Estética facial', 'Estética corporal', 'Depilação', 'Penteados', 'Outros',
];

/// Serviços de exemplo (só nomes, SEM preço). Entram desativados até a profissional preencher os valores.
const servicosExemplo = <String, List<String>>{
  'Cortes e finalização': ['Corte feminino', 'Corte infantil', 'Escova', 'Escova modelada', 'Babyliss', 'Finalização'],
  'Coloração': ['Coloração completa', 'Retoque de raiz', 'Tonalização', 'Correção de cor', 'Decapagem'],
  'Mechas e iluminação': ['Luzes', 'Mechas tradicionais', 'Balayage', 'Morena iluminada', 'Ombré hair', 'Contorno iluminado'],
  'Tratamentos': ['Hidratação', 'Nutrição', 'Reconstrução', 'Cauterização', 'Botox capilar', 'Cronograma capilar'],
  'Química': ['Progressiva', 'Alisamento', 'Relaxamento', 'Selagem', 'Outros procedimentos'],
};
const gruposComQuimica = {'Coloração', 'Mechas e iluminação', 'Química'};

const adicionaisSugeridos = <String>[
  'Excesso de volume', 'Comprimento extra', 'Quantidade adicional de produto', 'Descoloração anterior', 'Correção de cor',
  'Decapagem', 'Tratamento pré-química', 'Reconstrução', 'Tonalização', 'Matização', 'Produtos especiais',
];

/// Modelos prontos sugeridos: os itens são ligados aos serviços do salão pelo nome, quando existirem.
const modelosSugeridos = <String, List<String>>{
  'Mechas': ['Avaliação', 'Mechas tradicionais', 'Tonalização', 'Hidratação', 'Escova'],
  'Morena iluminada': ['Avaliação', 'Morena iluminada', 'Tonalização', 'Hidratação', 'Finalização'],
  'Coloração': ['Coloração completa', 'Hidratação', 'Escova'],
  'Progressiva': ['Avaliação', 'Progressiva', 'Hidratação', 'Finalização'],
  'Tratamento capilar': ['Avaliação', 'Hidratação', 'Nutrição', 'Reconstrução'],
};

// ------------------------------------------------------------------ simulador visual

class OpcaoCarac {
  final String id, nome, descricao, imagemB64;
  final bool ativo;
  const OpcaoCarac(this.id, this.nome, this.descricao, {this.imagemB64 = '', this.ativo = true});
  factory OpcaoCarac.de(Map<String, dynamic> m) =>
      OpcaoCarac(str(m['id']), str(m['nome']), str(m['descricao']), imagemB64: str(m['imagemB64']), ativo: m['ativo'] != false);
  Map<String, dynamic> paraMapa() => {'id': id, 'nome': nome, 'descricao': descricao, 'imagemB64': imagemB64, 'ativo': ativo};
  OpcaoCarac copia({String? nome, String? descricao, String? imagemB64, bool? ativo}) =>
      OpcaoCarac(id, nome ?? this.nome, descricao ?? this.descricao, imagemB64: imagemB64 ?? this.imagemB64, ativo: ativo ?? this.ativo);
}

class Carac {
  final String chave, nome, ajuda;
  final bool multi, ativo;
  final int ordem;
  final List<OpcaoCarac> opcoes;
  const Carac(this.chave, this.nome, this.ajuda, this.opcoes, {this.multi = false, this.ativo = true, this.ordem = 0});
  factory Carac.de(String id, Map<String, dynamic> m) => Carac(
        id,
        str(m['nome']),
        str(m['ajuda']),
        listaMapas(m['opcoes']).map(OpcaoCarac.de).where((o) => o.id.isNotEmpty).toList(),
        multi: m['multi'] == true,
        ativo: m['ativo'] != false,
        ordem: toInt(m['ordem']),
      );
  Map<String, dynamic> paraMapa() =>
      {'nome': nome, 'ajuda': ajuda, 'multi': multi, 'ativo': ativo, 'ordem': ordem, 'opcoes': opcoes.map((o) => o.paraMapa()).toList()};
  List<OpcaoCarac> get ativas => opcoes.where((o) => o.ativo).toList();
  String nomeDe(String id) => opcoes.firstWhere((o) => o.id == id, orElse: () => OpcaoCarac(id, id, '')).nome;
}

/// Biblioteca padrão (fotos de modelos geradas com IA, em assets/orc). A profissional pode trocar por fotos do salão no painel.
const caracteristicasPadrao = <Carac>[
  Carac('comprimento', 'Comprimento', 'Compare com a altura em que o cabelo termina.', [
    OpcaoCarac('muito_curto', 'Muito curto', 'Acima das orelhas ou estilo pixie.'),
    OpcaoCarac('curto', 'Curto', 'Na altura do queixo.'),
    OpcaoCarac('medio', 'Médio', 'Na altura dos ombros.'),
    OpcaoCarac('longo', 'Longo', 'Abaixo dos ombros, até o meio das costas.'),
    OpcaoCarac('extra_longo', 'Extra longo', 'Abaixo do meio das costas.'),
  ], ordem: 1),
  Carac('volume', 'Volume', 'Quantidade de cabelo: veja a largura total.', [
    OpcaoCarac('pouco', 'Pouco volume', 'Cabelo mais rente à cabeça.'),
    OpcaoCarac('medio', 'Volume médio', 'Volume natural, nem rente nem armado.'),
    OpcaoCarac('alto', 'Volume alto', 'Bastante cabelo, mais largo que os ombros.'),
    OpcaoCarac('muito_alto', 'Volume muito alto', 'Muito cabelo e bem armado.'),
  ], ordem: 2),
  Carac('espessura', 'Espessura dos fios', 'Pegue um fio entre os dedos: você quase não sente (fino) ou sente bem (grosso)?', [
    OpcaoCarac('fino', 'Fios finos', 'Quase não se sente o fio entre os dedos.'),
    OpcaoCarac('medio', 'Fios médios', 'Sente o fio, mas ele é macio.'),
    OpcaoCarac('grosso', 'Fios grossos', 'Fio firme e fácil de sentir.'),
  ], ordem: 3),
  Carac('textura', 'Textura', 'Como o cabelo fica quando seca naturalmente.', [
    OpcaoCarac('liso', 'Liso', 'Seca reto, sem ondas.'),
    OpcaoCarac('ondulado', 'Ondulado', 'Forma ondas em S.'),
    OpcaoCarac('cacheado', 'Cacheado', 'Forma cachos definidos.'),
    OpcaoCarac('crespo', 'Crespo', 'Cachos bem fechados, em zigue-zague.'),
  ], ordem: 4),
  Carac('condicao', 'Condição dos fios', 'Pode marcar mais de uma.', [
    OpcaoCarac('natural', 'Natural', 'Sem química ou coloração.'),
    OpcaoCarac('colorido', 'Colorido', 'Tem coloração.'),
    OpcaoCarac('descolorido', 'Descolorido', 'Já foi descolorido (luzes, mechas, platinado).'),
    OpcaoCarac('quimica', 'Com química anterior', 'Alisamento, relaxamento ou permanente.'),
    OpcaoCarac('progressiva', 'Com progressiva', 'Tem progressiva ou selagem.'),
    OpcaoCarac('ressecado', 'Ressecado', 'Áspero, sem brilho.'),
    OpcaoCarac('danificado', 'Danificado', 'Quebradiço, pontas duplas, elástico quando molhado.'),
    OpcaoCarac('coloracao_recente', 'Com coloração recente', 'Coloriu há menos de 30 dias.'),
  ], multi: true, ordem: 5),
];

const _ilustracoes = {
  'comprimento': {'muito_curto', 'curto', 'medio', 'longo', 'extra_longo'},
  'volume': {'pouco', 'medio', 'alto', 'muito_alto'},
  'espessura': {'fino', 'medio', 'grosso'},
  'textura': {'liso', 'ondulado', 'cacheado', 'crespo'},
};
const _iconesCondicao = {
  'natural': Icons.eco_outlined,
  'colorido': Icons.palette_outlined,
  'descolorido': Icons.auto_awesome_outlined,
  'quimica': Icons.science_outlined,
  'progressiva': Icons.straighten,
  'ressecado': Icons.water_drop_outlined,
  'danificado': Icons.heart_broken_outlined,
  'coloracao_recente': Icons.event_available_outlined,
};

bool temIlustracao(String chave, String id) => _ilustracoes[chave]?.contains(id) == true;

final _cacheB64 = <String, Uint8List>{};
Uint8List? bytesB64(String b64) {
  if (b64.isEmpty) return null;
  final k = '${b64.length}:${b64.hashCode}';
  return _cacheB64[k] ??= (() {
    try {
      return base64Decode(b64);
    } catch (_) {
      return Uint8List(0);
    }
  })();
}

/// Imagem de uma opção: a foto da profissional, a ilustração padrão ou um ícone.
class ImagemOpcao extends StatelessWidget {
  final String chave;
  final OpcaoCarac opcao;
  final double altura;
  const ImagemOpcao({super.key, required this.chave, required this.opcao, this.altura = 130});

  @override
  Widget build(BuildContext context) {
    final b = bytesB64(opcao.imagemB64);
    Widget img;
    if (b != null && b.isNotEmpty) {
      img = Image.memory(b, fit: BoxFit.cover, gaplessPlayback: true);
    } else if (temIlustracao(chave, opcao.id)) {
      img = Image.asset('assets/orc/${chave}_${opcao.id}.jpg', fit: BoxFit.cover, alignment: Alignment.topCenter);
    } else {
      img = Container(
        color: superficie2,
        alignment: Alignment.center,
        child: Icon(_iconesCondicao[opcao.id] ?? Icons.spa_outlined, size: altura * .38, color: dourado),
      );
    }
    return SizedBox(height: altura, width: double.infinity, child: img);
  }
}

/// Biblioteca do salão; enquanto ela não personalizou, usa a padrão.
Stream<List<Carac>> caracteristicasDe(String bid) => orcCol(bid, 'orc_caracteristicas').snapshots().map((s) {
      if (s.docs.isEmpty) return caracteristicasPadrao.toList();
      final l = s.docs.map((d) => Carac.de(d.id, d.data())).toList()..sort((a, b) => a.ordem.compareTo(b.ordem));
      return l;
    });

/// Grava a biblioteca padrão no salão (para a profissional poder editar).
Future<void> gravarBibliotecaPadrao(String bid) async {
  final b = db.batch();
  for (final c in caracteristicasPadrao) {
    b.set(orcCol(bid, 'orc_caracteristicas').doc(c.chave), c.paraMapa());
  }
  await b.commit();
}

// ------------------------------------------------------------------ histórico químico

class PerguntaQuimica {
  final String chave, texto;
  final List<String> opcoes;
  const PerguntaQuimica(this.chave, this.texto, this.opcoes);
}

const naoSei = 'Não sei informar';
const perguntasQuimicas = <PerguntaQuimica>[
  PerguntaQuimica('coloracao', 'O cabelo possui coloração?', ['Sim', 'Não', naoSei]),
  PerguntaQuimica('descolorido', 'Já foi descolorido?', ['Sim', 'Não', naoSei]),
  PerguntaQuimica('progressiva', 'Possui progressiva?', ['Sim', 'Não', naoSei]),
  PerguntaQuimica('outra', 'Possui outra química?', ['Sim', 'Não', naoSei]),
  PerguntaQuimica('ultimo', 'Quando realizou o último procedimento?', ['Menos de 1 mês', '1 a 3 meses', '3 a 6 meses', 'Mais de 6 meses', 'Nunca fiz', naoSei]),
];

// ------------------------------------------------------------------ situação do orçamento

const tiposFoto = <String, String>{
  'frente': 'Frente',
  'lateral': 'Lateral',
  'costas': 'Costas',
  'raiz': 'Raiz',
  'outra': 'Outra',
  'referencia': 'Referência do resultado',
};

/// Situação considerando a validade (pendente/aprovado vencido = expirado).
String statusEfetivo(Map<String, dynamic> o) {
  final s = str(o['status']);
  final v = toDate(o['validoAte']);
  if ((s == 'pendente' || s == 'aprovado') && v != null && v.isBefore(DateTime.now())) return 'expirado';
  return s.isEmpty ? 'pendente' : s;
}

const nomesStatus = {
  'pendente': 'Pendente',
  'aprovado': 'Aprovado',
  'recusado': 'Recusado',
  'agendado': 'Agendado',
  'expirado': 'Expirado',
};

Color corStatus(String s) => switch (s) {
      'aprovado' => verdeOk,
      'recusado' => vermelho,
      'agendado' => const Color(0xFF1F6FBF),
      'expirado' => const Color(0xFF8A8A8A),
      _ => laranja,
    };

class SeloStatus extends StatelessWidget {
  final String status;
  const SeloStatus(this.status, {super.key});
  @override
  Widget build(BuildContext context) {
    final c = corStatus(status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: c.withAlpha(28), borderRadius: BorderRadius.circular(20), border: Border.all(color: c.withAlpha(120))),
      child: Text(nomesStatus[status] ?? status, style: TextStyle(color: c, fontWeight: FontWeight.w800, fontSize: 12)),
    );
  }
}

/// "R$ 180,00" ou "R$ 180,00 a R$ 220,00".
String faixa(num min, num max) => min == max ? brl(min) : '${brl(min)} a ${brl(max)}';

/// Valor do serviço no orçamento on-line, como o salão ou a profissional configurou
/// (preço fixo, faixa, tabela por características ou por hora).
String precoOrcamento(Map<String, dynamic> servico) {
  final o = mapa(servico['orcamento']);
  if (o['exigeAvaliacao'] == true) return 'sob avaliação';
  switch (str(o['tipo'])) {
    case 'faixa':
      final mi = toDouble(o['precoMin']), ma = toDouble(o['precoMax']);
      if (mi <= 0 && ma <= 0) return 'sob avaliação';
      return faixa(mi, math.max(mi, ma));
    case 'tempo':
      final h = toDouble(o['precoHora']);
      return h > 0 ? '${brl(h)}/hora' : 'sob avaliação';
    case 'tabela':
      final regras = listaMapas(o['regras']).where((r) => toDouble(r['preco']) > 0).toList();
      if (regras.isEmpty) return 'sob avaliação';
      final mi = regras.map((r) => toDouble(r['preco'])).reduce(math.min);
      final ma = regras.map((r) => math.max(toDouble(r['preco']), toDouble(r['precoMax']))).reduce(math.max);
      return faixa(mi, ma);
    default:
      final p = toDouble(servico['preco']);
      return p > 0 ? brl(p) : 'sob avaliação';
  }
}

String duracaoTexto(int min) {
  if (min < 60) return '$min min';
  final h = min ~/ 60, m = min % 60;
  return m == 0 ? '${h}h' : '${h}h${m.toString().padLeft(2, '0')}';
}

/// Texto das características escolhidas ("Comprimento: Longo · Volume: Alto ...").
List<(String, String)> caracteristicasTexto(Map<String, dynamic> escolhidas, List<Carac> caracs) {
  final out = <(String, String)>[];
  for (final c in caracs) {
    final v = escolhidas[c.chave];
    if (v == null) continue;
    final ids = v is List ? v.map((e) => e.toString()).toList() : [v.toString()];
    if (ids.isEmpty) continue;
    out.add((c.nome, ids.map(c.nomeDe).join(', ')));
  }
  return out;
}

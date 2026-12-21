// Orçamento Inteligente — agendar o orçamento NA AGENDA DE SEMPRE do salão (não existe segunda agenda).
// Duração = soma dos serviços (+ intervalos); horários vêm da mesma grade do agendamento normal;
// depois de criado, o servidor liga o agendamento ao orçamento e grava o valor calculado.
import 'package:flutter/material.dart';

import '../core/agenda_service.dart';
import '../core/config.dart';
import '../core/seletor_horario.dart';
import '../core/util.dart';
import '../core/widgets.dart';
import 'orc_base.dart';

class AgendarOrcamentoPage extends StatefulWidget {
  final String bid, oid;
  final Map<String, dynamic> orc;
  final bool equipe; // salão/profissional convertendo o orçamento
  final bool avaliacao; // orçamento estimado: agenda só a avaliação
  final String? profissionalFixo; // profissional logada (só agenda na própria agenda)
  const AgendarOrcamentoPage({
    super.key,
    required this.bid,
    required this.oid,
    required this.orc,
    this.equipe = false,
    this.avaliacao = false,
    this.profissionalFixo,
  });
  @override
  State<AgendarOrcamentoPage> createState() => _AgendarOrcamentoPageState();
}

class _AgendarOrcamentoPageState extends State<AgendarOrcamentoPage> {
  late final Future<(AppConfig, List<Doc>, OrcConfig)> _dados = _carregar();
  Doc? _prof;
  DateTime? _dia;
  DateTime? _hora;
  bool _salvando = false;
  late bool _avaliacao = widget.avaliacao;

  Future<(AppConfig, List<Doc>, OrcConfig)> _carregar() async {
    barbeariaId = widget.bid; // a agenda do salão do orçamento
    final r = await Future.wait([
      db.collection('barbearias').doc(widget.bid).get(),
      orcCol(widget.bid, 'profissionais').orderBy('nome').get(),
      orcCol(widget.bid, 'orc_config').doc('geral').get(),
    ]);
    final salao = r[0] as dynamic;
    final profs = ((r[1] as dynamic).docs as List).cast<Doc>().where((d) => d.data()['ativo'] != false).toList();
    final cfg = AppConfig.fromMap(widget.bid, salao.data() as Map<String, dynamic>?);
    final ocfg = OrcConfig.de((r[2] as dynamic).data() as Map<String, dynamic>?);
    final fixo = widget.profissionalFixo ?? (widget.equipe ? null : str(widget.orc['profissionalId']));
    final pre = (fixo != null && fixo.isNotEmpty) ? fixo : str(widget.orc['profissionalId']);
    for (final p in profs) {
      if (p.id == pre) _prof = p;
    }
    if (_prof == null && profs.length == 1) _prof = profs.first;
    return (cfg, profs, ocfg);
  }

  int _duracao(OrcConfig o) => _avaliacao ? o.avaliacaoMin : (toInt(widget.orc['duracaoTotalMin']) <= 0 ? 60 : toInt(widget.orc['duracaoTotalMin']));

  List<DateTime> _dias(AppConfig cfg) {
    if (_prof == null) return [];
    final hoje = inicioDia(DateTime.now());
    return [
      for (var i = 0; i < 60; i++)
        if (periodosDoDia(_prof!.data(), cfg, DateTime(hoje.year, hoje.month, hoje.day + i).weekday).isNotEmpty)
          DateTime(hoje.year, hoje.month, hoje.day + i),
    ];
  }

  Future<void> _confirmar(AppConfig cfg, OrcConfig ocfg) async {
    if (_prof == null || _hora == null) return;
    final nomes = listaTextos(widget.orc['servicoNomes']).join(' + ');
    final nome = _avaliacao ? 'Avaliação: $nomes' : nomes;
    final valor = _avaliacao ? 0.0 : toDouble(widget.orc['totalMin']);
    final ok = await confirmar(
      context,
      '$nome\ncom ${_prof!.data()['nome']}\n${fmtData(_hora!)} às ${fmtHora(_hora!)} · ${duracaoTexto(_duracao(ocfg))}\n'
      '${_avaliacao ? 'O valor é confirmado na avaliação.' : 'Valor: ${faixa(toDouble(widget.orc['totalMin']), toDouble(widget.orc['totalMax']))}'}',
    );
    if (!ok || !mounted) return;
    setState(() => _salvando = true);
    String? agId;
    try {
      barbeariaId = widget.bid;
      final ids = listaTextos(widget.orc['servicoIds']);
      agId = await AgendaService.criar(
        clienteUid: str(widget.orc['clienteUid']),
        clienteNome: str(widget.orc['clienteNome']),
        clienteTelefone: str(widget.orc['clienteTelefone']),
        clienteEmail: str(widget.orc['clienteEmail']),
        servico: {'nome': nome, 'preco': valor, 'duracaoMin': _duracao(ocfg)},
        servicoId: ids.isEmpty ? 'orcamento' : ids.first,
        profissional: _prof!.data(),
        profissionalId: _prof!.id,
        inicio: _hora!,
        valor: valor,
        duracaoMin: _duracao(ocfg),
        obs: 'Orçamento ${widget.orc['fechado'] == true ? 'fechado' : 'estimado'}: ${faixa(toDouble(widget.orc['totalMin']), toDouble(widget.orc['totalMax']))}',
        origem: widget.equipe ? 'orcamento_salao' : 'orcamento',
        pagamentoExigido: !widget.equipe && cfg.pagamentoApp == 'obrigatorio',
      );
      await orcChamar('orcVincularAgendamento', {
        'barbeariaId': widget.bid,
        'orcamentoId': widget.oid,
        'agendamentoId': agId,
        'avaliacao': _avaliacao,
      });
      if (!mounted) return;
      aviso(context, _avaliacao ? 'Avaliação agendada!' : 'Horário agendado!');
      Navigator.pop(context);
    } catch (e) {
      // não deixa horário "solto" se o vínculo falhar
      if (agId != null) {
        try {
          await AgendaService.cancelar(agId, por: widget.equipe ? 'barbearia' : 'cliente');
        } catch (_) {}
      }
      if (mounted) aviso(context, 'Não foi possível agendar: $e');
    } finally {
      if (mounted) setState(() => _salvando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_avaliacao ? 'Agendar avaliação' : 'Agendar orçamento')),
      body: FutureBuilder<(AppConfig, List<Doc>, OrcConfig)>(
        future: _dados,
        builder: (c, s) {
          if (s.hasError) return ErroTela(s.error);
          if (!s.hasData) return const Center(child: CircularProgressIndicator());
          final (cfg, profs, ocfg) = s.data!;
          final travado = widget.profissionalFixo != null || (!widget.equipe && str(widget.orc['profissionalId']).isNotEmpty);
          final dias = _dias(cfg);
          if (_dia == null && dias.isNotEmpty) _dia = dias.first;
          return ConfigScope(
            config: cfg,
            child: ListView(padding: paddingFormulario(context), children: [
              Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 760),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    Card(
                      child: ListTile(
                        leading: const Icon(Icons.request_quote_outlined),
                        title: Text(listaTextos(widget.orc['servicoNomes']).join(' + ')),
                        subtitle: Text('${str(widget.orc['clienteNome'])} · ${_avaliacao ? 'avaliação de ${duracaoTexto(ocfg.avaliacaoMin)}' : 'duração total ${duracaoTexto(_duracao(ocfg))}'}'),
                      ),
                    ),
                    if (widget.equipe && widget.orc['precisaAvaliacao'] == true)
                      SwitchListTile(
                        title: const Text('Agendar só a avaliação'),
                        value: _avaliacao,
                        onChanged: (v) => setState(() {
                          _avaliacao = v;
                          _hora = null;
                        }),
                      ),
                    const Secao('Profissional'),
                    if (profs.isEmpty) const Text('Nenhuma profissional ativa no salão.'),
                    Wrap(spacing: 8, runSpacing: 6, children: [
                      for (final p in profs)
                        if (!travado || p.id == _prof?.id)
                          ChoiceChip(
                            avatar: AvatarProf(p.data(), raio: 12),
                            label: Text(str(p.data()['nome'])),
                            selected: _prof?.id == p.id,
                            onSelected: travado
                                ? null
                                : (_) => setState(() {
                                      _prof = p;
                                      _dia = null;
                                      _hora = null;
                                    }),
                          ),
                    ]),
                    const Secao('Dia'),
                    if (_prof == null)
                      Text('Escolha a profissional.', style: TextStyle(color: textoSuave))
                    else if (dias.isEmpty)
                      Text('Sem dias de atendimento nos próximos 60 dias.', style: TextStyle(color: textoSuave))
                    else
                      SizedBox(
                        height: 70,
                        child: ListView(scrollDirection: Axis.horizontal, children: [
                          for (final d in dias)
                            Padding(
                              padding: const EdgeInsets.only(right: 6),
                              child: ChoiceChip(
                                label: Column(mainAxisSize: MainAxisSize.min, children: [
                                  Text(fmtDiaSemana(d), style: const TextStyle(fontSize: 11)),
                                  Text(fmtDataCurta(d), style: const TextStyle(fontWeight: FontWeight.w800)),
                                ]),
                                selected: _dia != null && mesmoDia(_dia!, d),
                                onSelected: (_) => setState(() {
                                  _dia = d;
                                  _hora = null;
                                }),
                              ),
                            ),
                        ]),
                      ),
                    const Secao('Horário'),
                    if (_prof != null && _dia != null)
                      SeletorHorario(
                        key: ValueKey('${_prof!.id}${_dia!.toIso8601String()}${_duracao(ocfg)}'),
                        profissionalId: _prof!.id,
                        dia: _dia!,
                        duracaoMin: _duracao(ocfg),
                        selecionado: _hora,
                        onSelect: (h) => setState(() => _hora = h),
                      ),
                    const SizedBox(height: 18),
                    FilledButton(
                      onPressed: (_hora == null || _salvando) ? null : () => _confirmar(cfg, ocfg),
                      child: Text(_hora == null ? 'Escolha um horário' : 'Confirmar ${fmtData(_hora!)} às ${fmtHora(_hora!)}'),
                    ),
                  ]),
                ),
              ),
            ]),
          );
        },
      ),
    );
  }
}

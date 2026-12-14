import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors.dart';
import '../../data/agenda.dart';
import '../../data/models.dart';
import '../../data/repositories.dart';
import '../../theme/blyse_tokens.dart';
import '../../widgets/blyse_widgets.dart';
import 'agenda_tab.dart';

final _servicesProvider = StreamProvider.autoDispose.family<List<ServiceItem>, String>(
  (ref, companyId) => ref.watch(agendaRepositoryProvider).watchServices(companyId),
);

/// Novo agendamento: cliente → serviços → profissional → dia → horário livre.
class NewAppointmentScreen extends ConsumerStatefulWidget {
  const NewAppointmentScreen({super.key, required this.company, required this.initialDate, this.initialProfessional, this.initialClient});
  final MyCompany company;
  final String initialDate;
  final String? initialProfessional;
  final ClientItem? initialClient;
  @override
  ConsumerState<NewAppointmentScreen> createState() => _NewAppointmentScreenState();
}

class _NewAppointmentScreenState extends ConsumerState<NewAppointmentScreen> {
  ClientItem? _client;
  final Set<String> _serviceIds = {};
  String? _pro;
  late String _date;
  String? _time;
  List<String>? _slots;
  String? _slotsError;
  final _notes = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _date = widget.initialDate.compareTo(spToday()) < 0 ? spToday() : widget.initialDate;
    _pro = widget.initialProfessional;
    _client = widget.initialClient;
  }

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  String? get _me => ref.read(authRepositoryProvider).currentUser?.uid;

  Future<void> _loadSlots() async {
    setState(() {
      _slots = null;
      _slotsError = null;
      _time = null;
    });
    final pro = _pro;
    if (pro == null || _serviceIds.isEmpty) return;
    final repo = ref.read(agendaRepositoryProvider);
    try {
      final s = await repo.availability(widget.company.companyId, pro, _serviceIds.toList(), _date);
      if (mounted) setState(() => _slots = s);
    } catch (e) {
      if (mounted) setState(() => _slotsError = friendlyError(e));
    }
  }

  Future<void> _pickClient() async {
    final picked = await showModalBottomSheet<ClientItem>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => FractionallySizedBox(heightFactor: 0.85, child: ClientPickerSheet(company: widget.company)),
    );
    if (picked != null && mounted) setState(() => _client = picked);
  }

  Future<void> _pickDate() async {
    final now = parseIso(spToday());
    final d = await showDatePicker(context: context, firstDate: now, lastDate: now.add(const Duration(days: 365)), initialDate: parseIso(_date));
    if (d != null && mounted) {
      setState(() => _date = isoDate(d));
      unawaited(_loadSlots());
    }
  }

  Future<void> _submit() async {
    if (_client == null || _serviceIds.isEmpty || _pro == null || _time == null) {
      setState(() => _error = 'Escolha cliente, serviço, profissional e horário.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final repo = ref.read(agendaRepositoryProvider);
    final messenger = ScaffoldMessenger.of(context);
    final nav = Navigator.of(context);
    try {
      await repo.create(widget.company.companyId,
          clientId: _client!.id, professionalUid: _pro!, serviceIds: _serviceIds.toList(), date: _date, time: _time!, notes: _notes.text);
      nav.pop();
      messenger.showSnackBar(SnackBar(content: Text('Atendimento agendado para ${_client!.name}.')));
    } catch (e) {
      if (mounted) setState(() => _error = friendlyError(e, fallback: 'Não foi possível agendar.'));
      if (mounted) unawaited(_loadSlots());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final services = ref.watch(_servicesProvider(widget.company.companyId)).valueOrNull ?? const <ServiceItem>[];
    final allPros = ref.watch(professionalsProvider(widget.company.companyId)).valueOrNull ?? const <Professional>[];
    final manageAll = widget.company.can('agenda.manage');
    final chosen = services.where((s) => _serviceIds.contains(s.id)).toList();
    final pros = allPros.where((p) => (manageAll || p.uid == _me) && chosen.every((s) => s.doneBy(p.uid))).toList();
    if (_pro != null && pros.isNotEmpty && !pros.any((p) => p.uid == _pro)) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          setState(() => _pro = pros.first.uid);
          unawaited(_loadSlots());
        }
      });
    }
    _pro ??= pros.isNotEmpty ? pros.first.uid : null;
    final total = chosen.fold<int>(0, (a, s) => a + s.priceCents);
    final minutes = chosen.fold<int>(0, (a, s) => a + s.durationMin);
    final d = parseIso(_date);

    return Scaffold(
      appBar: AppBar(title: const Text('Novo agendamento')),
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.all(BlyseSpace.s5), children: [
          const Text('Cliente', style: BlyseType.label),
          const Gap(BlyseSpace.s2),
          Card(
            child: ListTile(
              leading: const Icon(Icons.person_outline),
              title: Text(_client?.name ?? 'Selecionar cliente'),
              subtitle: _client?.phone != null ? Text(formatPhone(_client!.phone)) : null,
              trailing: const Icon(Icons.chevron_right),
              onTap: _pickClient,
            ),
          ),
          const Gap(BlyseSpace.s5),
          const Text('Serviços', style: BlyseType.label),
          const Gap(BlyseSpace.s2),
          if (services.isEmpty) const BlyseBanner(message: 'Nenhum serviço ativo. Cadastre serviços no painel web.', tone: BannerTone.warning),
          Wrap(spacing: BlyseSpace.s2, runSpacing: BlyseSpace.s2, children: [
            for (final s in services)
              FilterChip(
                label: Text('${s.name} · ${s.durationMin} min'),
                selected: _serviceIds.contains(s.id),
                onSelected: (on) {
                  setState(() => on ? _serviceIds.add(s.id) : _serviceIds.remove(s.id));
                  unawaited(_loadSlots());
                },
              ),
          ]),
          if (chosen.isNotEmpty)
            Padding(padding: const EdgeInsets.only(top: BlyseSpace.s2), child: Text('Total: $minutes min · ${brl(total)}', style: BlyseType.caption)),
          const Gap(BlyseSpace.s5),
          DropdownButtonFormField<String>(
            value: pros.any((p) => p.uid == _pro) ? _pro : null,
            decoration: const InputDecoration(labelText: 'Profissional'),
            items: [for (final p in pros) DropdownMenuItem(value: p.uid, child: Text(p.name))],
            onChanged: (v) {
              setState(() => _pro = v);
              unawaited(_loadSlots());
            },
          ),
          const Gap(BlyseSpace.s4),
          OutlinedButton.icon(
            onPressed: _pickDate,
            icon: const Icon(Icons.calendar_today_outlined),
            label: Text('${weekdaysShort[d.weekday - 1]}, ${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}/${d.year}'),
          ),
          const Gap(BlyseSpace.s4),
          const Text('Horários livres', style: BlyseType.label),
          const Gap(BlyseSpace.s2),
          if (_serviceIds.isEmpty || _pro == null)
            Text('Escolha serviço e profissional.', style: BlyseType.bodySm.copyWith(color: BlyseColors.neutralTextSecondary))
          else if (_slotsError != null)
            BlyseBanner(message: _slotsError!, tone: BannerTone.danger)
          else if (_slots == null)
            Center(child: TextButton(onPressed: _loadSlots, child: const Text('Ver horários')))
          else if (_slots!.isEmpty)
            Text('Nenhum horário livre neste dia.', style: BlyseType.bodySm.copyWith(color: BlyseColors.neutralTextSecondary))
          else
            Wrap(spacing: BlyseSpace.s2, runSpacing: BlyseSpace.s2, children: [
              for (final t in _slots!) ChoiceChip(label: Text(t), selected: _time == t, onSelected: (_) => setState(() => _time = t)),
            ]),
          const Gap(BlyseSpace.s4),
          TextField(controller: _notes, decoration: const InputDecoration(labelText: 'Observações (opcional)'), maxLength: 500, maxLines: 2),
          if (_error != null) ...[BlyseBanner(message: _error!, tone: BannerTone.danger), const Gap(BlyseSpace.s3)],
          BlyseButton(label: 'Agendar', loading: _busy, onPressed: _submit),
        ]),
      ),
    );
  }
}

/// Busca de cliente com cadastro rápido.
class ClientPickerSheet extends ConsumerStatefulWidget {
  const ClientPickerSheet({super.key, required this.company});
  final MyCompany company;
  @override
  ConsumerState<ClientPickerSheet> createState() => _ClientPickerSheetState();
}

class _ClientPickerSheetState extends ConsumerState<ClientPickerSheet> {
  final _q = TextEditingController();
  Timer? _debounce;
  List<ClientItem>? _results;
  String? _error;

  @override
  void initState() {
    super.initState();
    unawaited(_search());
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _q.dispose();
    super.dispose();
  }

  Future<void> _search() async {
    final repo = ref.read(agendaRepositoryProvider);
    final uid = ref.read(authRepositoryProvider).currentUser?.uid;
    try {
      final r = await repo.searchClients(widget.company.companyId, _q.text,
          onlyProfessional: widget.company.can('clients.view') ? null : uid);
      if (mounted) setState(() => _results = r);
    } catch (e) {
      if (mounted) setState(() => _error = friendlyError(e));
    }
  }

  Future<void> _create() async {
    final name = TextEditingController(text: _q.text.trim());
    final phone = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Novo cliente'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: name, decoration: const InputDecoration(labelText: 'Nome'), textCapitalization: TextCapitalization.words),
          const Gap(BlyseSpace.s3),
          TextField(controller: phone, decoration: const InputDecoration(labelText: 'Celular (opcional)'), keyboardType: TextInputType.phone),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Cadastrar')),
        ],
      ),
    );
    final n = name.text.trim();
    final p = phone.text;
    name.dispose();
    phone.dispose();
    if (!(ok ?? false) || n.length < 2 || !mounted) return;
    final repo = ref.read(agendaRepositoryProvider);
    final uid = ref.read(authRepositoryProvider).currentUser!.uid;
    final nav = Navigator.of(context);
    try {
      final id = await repo.createClient(widget.company.companyId, uid, name: n, phone: p);
      nav.pop(ClientItem(id: id, name: n, phone: p, visits: 0, lastVisit: null, notes: '', preferences: ''));
    } catch (e) {
      if (mounted) setState(() => _error = friendlyError(e));
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: BlyseSpace.s5),
        child: Column(children: [
          TextField(
            controller: _q,
            autofocus: true,
            decoration: const InputDecoration(labelText: 'Buscar por nome ou celular', prefixIcon: Icon(Icons.search)),
            onChanged: (_) {
              _debounce?.cancel();
              _debounce = Timer(const Duration(milliseconds: 300), () => unawaited(_search()));
            },
          ),
          if (widget.company.can('clients.manage'))
            Align(alignment: AlignmentDirectional.centerEnd, child: TextButton.icon(onPressed: _create, icon: const Icon(Icons.person_add_alt), label: const Text('Novo cliente'))),
          if (_error != null) BlyseBanner(message: _error!, tone: BannerTone.danger),
          Expanded(
            child: _results == null
                ? const Center(child: CircularProgressIndicator())
                : _results!.isEmpty
                    ? const EmptyState(icon: Icons.person_search_outlined, title: 'Nenhum cliente encontrado')
                    : ListView.builder(
                        itemCount: _results!.length,
                        itemBuilder: (_, i) {
                          final c = _results![i];
                          return ListTile(
                            leading: CircleAvatar(backgroundColor: BlyseColors.brandTint, child: Text(c.name.isEmpty ? '?' : c.name[0].toUpperCase())),
                            title: Text(c.name),
                            subtitle: Text(formatPhone(c.phone)),
                            onTap: () => Navigator.of(context).pop(c),
                          );
                        },
                      ),
          ),
        ]),
      );
}

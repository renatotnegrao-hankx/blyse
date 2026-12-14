import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors.dart';
import '../../data/agenda.dart';
import '../../data/models.dart';
import '../../data/repositories.dart';
import '../../theme/blyse_tokens.dart';
import '../../widgets/blyse_widgets.dart';
import '../agenda/new_appointment_screen.dart';

/// Aba Clientes: busca e acesso ao perfil.
class ClientsTab extends ConsumerStatefulWidget {
  const ClientsTab({super.key, required this.company});
  final MyCompany company;
  @override
  ConsumerState<ClientsTab> createState() => _ClientsTabState();
}

class _ClientsTabState extends ConsumerState<ClientsTab> {
  final _q = TextEditingController();
  Timer? _debounce;
  List<ClientItem>? _list;
  String? _error;

  bool get _all => widget.company.can('clients.view');
  bool get _own => !_all && widget.company.can('clients.view_own');

  @override
  void initState() {
    super.initState();
    if (_all || _own) unawaited(_search());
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
      final r = await repo.searchClients(widget.company.companyId, _q.text, onlyProfessional: _own ? uid : null);
      if (mounted) setState(() {
        _list = r;
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = friendlyError(e, fallback: 'Não foi possível carregar os clientes.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_all && !_own) {
      return const EmptyState(icon: Icons.lock_outline, title: 'Sem acesso aos clientes', description: 'Peça a quem administra a empresa para liberar.');
    }
    return RefreshIndicator(
      onRefresh: _search,
      child: ListView(padding: const EdgeInsets.all(BlyseSpace.s5), children: [
        const Text('Clientes', style: BlyseType.h1),
        if (_own) Text('Clientes que você já atendeu.', style: BlyseType.bodySm.copyWith(color: BlyseColors.neutralTextSecondary)),
        const Gap(BlyseSpace.s4),
        TextField(
          controller: _q,
          decoration: const InputDecoration(labelText: 'Buscar por nome ou celular', prefixIcon: Icon(Icons.search)),
          onChanged: (_) {
            _debounce?.cancel();
            _debounce = Timer(const Duration(milliseconds: 300), () => unawaited(_search()));
          },
        ),
        const Gap(BlyseSpace.s3),
        if (_error != null) BlyseBanner(message: _error!, tone: BannerTone.danger),
        if (_list == null && _error == null) const Padding(padding: EdgeInsets.all(BlyseSpace.s8), child: Center(child: CircularProgressIndicator())),
        if (_list != null && _list!.isEmpty) const EmptyState(icon: Icons.person_search_outlined, title: 'Nenhum cliente encontrado'),
        if (_list != null)
          for (final c in _list!)
            Card(
              margin: const EdgeInsets.only(bottom: BlyseSpace.s2),
              child: ListTile(
                leading: CircleAvatar(backgroundColor: BlyseColors.brandTint, foregroundColor: BlyseColors.brandWine, child: Text(c.name.isEmpty ? '?' : c.name[0].toUpperCase())),
                title: Text(c.name),
                subtitle: Text('${formatPhone(c.phone).isEmpty ? 'Sem celular' : formatPhone(c.phone)} · ${c.visits} visita(s)'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => ClientScreen(company: widget.company, clientId: c.id))),
              ),
            ),
      ]),
    );
  }
}

typedef _ClientKey = ({String companyId, String id});
typedef _HistKey = ({String companyId, String id, String? pro});
final _clientProvider = StreamProvider.autoDispose.family<ClientItem?, _ClientKey>(
  (ref, k) => ref.watch(agendaRepositoryProvider).watchClient(k.companyId, k.id),
);
final _historyProvider = StreamProvider.autoDispose.family<List<Appointment>, _HistKey>(
  (ref, k) => ref.watch(agendaRepositoryProvider).watchClientHistory(k.companyId, k.id, onlyProfessional: k.pro),
);

/// Perfil do cliente: contato, preferências e histórico.
class ClientScreen extends ConsumerWidget {
  const ClientScreen({super.key, required this.company, required this.clientId});
  final MyCompany company;
  final String clientId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final client = ref.watch(_clientProvider((companyId: company.companyId, id: clientId)));
    final uid = ref.watch(authRepositoryProvider).currentUser?.uid;
    final seeAll = company.can('agenda.view_all');
    final seeOwn = !seeAll && company.can('agenda.view_own');
    final history = (seeAll || seeOwn) ? ref.watch(_historyProvider((companyId: company.companyId, id: clientId, pro: seeOwn ? uid : null))) : null;
    final canBook = company.can('agenda.manage') || company.can('agenda.manage_own');

    return Scaffold(
      appBar: AppBar(title: const Text('Cliente')),
      floatingActionButton: canBook && client.valueOrNull != null
          ? FloatingActionButton.extended(
              onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
                builder: (_) => NewAppointmentScreen(company: company, initialDate: spToday(), initialClient: client.valueOrNull),
              )),
              icon: const Icon(Icons.event_available),
              label: const Text('Agendar'),
            )
          : null,
      body: client.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Padding(padding: const EdgeInsets.all(BlyseSpace.s5), child: BlyseBanner(message: friendlyError(e), tone: BannerTone.danger)),
        data: (c) => c == null
            ? const EmptyState(icon: Icons.person_off_outlined, title: 'Cliente não encontrado')
            : ListView(padding: const EdgeInsets.fromLTRB(BlyseSpace.s5, BlyseSpace.s5, BlyseSpace.s5, 96), children: [
                Text(c.name, style: BlyseType.h1),
                Text(formatPhone(c.phone).isEmpty ? 'Sem celular' : formatPhone(c.phone), style: BlyseType.body.copyWith(color: BlyseColors.neutralTextSecondary)),
                const Gap(BlyseSpace.s4),
                Row(children: [
                  Expanded(child: _Stat(label: 'Visitas', value: '${c.visits}')),
                  const SizedBox(width: BlyseSpace.s3),
                  Expanded(child: _Stat(label: 'Última visita', value: c.lastVisit == null ? '—' : '${c.lastVisit!.day.toString().padLeft(2, '0')}/${c.lastVisit!.month.toString().padLeft(2, '0')}/${c.lastVisit!.year}')),
                ]),
                if (c.preferences.isNotEmpty) ...[const Gap(BlyseSpace.s4), const Text('Preferências', style: BlyseType.label), Text(c.preferences)],
                if (c.notes.isNotEmpty) ...[const Gap(BlyseSpace.s4), const Text('Observações', style: BlyseType.label), Text(c.notes)],
                const Gap(BlyseSpace.s5),
                const Text('Histórico', style: BlyseType.h3),
                const Gap(BlyseSpace.s2),
                if (history == null)
                  Text('Sem acesso ao histórico da agenda.', style: BlyseType.bodySm.copyWith(color: BlyseColors.neutralTextSecondary))
                else
                  ...history.when(
                    loading: () => [const LinearProgressIndicator()],
                    error: (e, _) => [BlyseBanner(message: friendlyError(e), tone: BannerTone.danger)],
                    data: (list) => list.isEmpty
                        ? [Text('Nenhum atendimento ainda.', style: BlyseType.bodySm.copyWith(color: BlyseColors.neutralTextSecondary))]
                        : [
                            for (final a in list)
                              ListTile(
                                contentPadding: EdgeInsets.zero,
                                title: Text(a.serviceNames.join(' + ')),
                                subtitle: Text('${a.date.substring(8)}/${a.date.substring(5, 7)}/${a.date.substring(0, 4)} ${hhmm(a.startMin)} · ${a.professionalName}'),
                                trailing: Text(a.status.label, style: BlyseType.caption),
                              ),
                          ],
                  ),
              ]),
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Card(
        child: Padding(
          padding: const EdgeInsets.all(BlyseSpace.s3),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label, style: BlyseType.caption.copyWith(color: BlyseColors.neutralTextSecondary)),
            Text(value, style: BlyseType.h2),
          ]),
        ),
      );
}

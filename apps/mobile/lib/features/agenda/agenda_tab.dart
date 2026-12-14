import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors.dart';
import '../../data/agenda.dart';
import '../../data/models.dart';
import '../../data/repositories.dart';
import '../../theme/blyse_tokens.dart';
import '../../widgets/blyse_widgets.dart';
import 'new_appointment_screen.dart';

final _selectedDateProvider = StateProvider.autoDispose<String>((ref) => spToday());
final _proFilterProvider = StateProvider.autoDispose<String?>((ref) => null);

typedef _DayKey = ({String companyId, String date, String? pro});
final _dayProvider = StreamProvider.autoDispose.family<List<Appointment>, _DayKey>(
  (ref, k) => ref.watch(agendaRepositoryProvider).watchDay(k.companyId, k.date, onlyProfessional: k.pro),
);
final professionalsProvider = StreamProvider.autoDispose.family<List<Professional>, String>(
  (ref, companyId) => ref.watch(agendaRepositoryProvider).watchProfessionals(companyId),
);

Color _hex(String h) => Color(int.tryParse('FF${h.replaceFirst('#', '')}', radix: 16) ?? 0xFFD00072);

/// Aba Agenda: dia selecionado, filtro por profissional, ações rápidas.
class AgendaTab extends ConsumerWidget {
  const AgendaTab({super.key, required this.company});
  final MyCompany company;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final viewAll = company.can('agenda.view_all');
    final viewOwn = company.can('agenda.view_own');
    final me = ref.watch(authRepositoryProvider).currentUser?.uid;
    if (!viewAll && !viewOwn) {
      return const EmptyState(icon: Icons.lock_outline, title: 'Sem acesso à agenda', description: 'Peça a quem administra a empresa para liberar.');
    }
    final date = ref.watch(_selectedDateProvider);
    final proFilter = viewAll ? ref.watch(_proFilterProvider) : me;
    final day = ref.watch(_dayProvider((companyId: company.companyId, date: date, pro: proFilter)));
    final pros = ref.watch(professionalsProvider(company.companyId)).valueOrNull ?? const [];
    final canBook = company.can('agenda.manage') || company.can('agenda.manage_own');

    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: canBook
          ? FloatingActionButton.extended(
              onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
                builder: (_) => NewAppointmentScreen(company: company, initialDate: date, initialProfessional: proFilter),
              )),
              icon: const Icon(Icons.add),
              label: const Text('Agendar'),
            )
          : null,
      body: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(BlyseSpace.s5, BlyseSpace.s5, BlyseSpace.s5, BlyseSpace.s2),
          child: Row(children: [
            const Expanded(child: Text('Agenda', style: BlyseType.h1)),
            TextButton(onPressed: () => ref.read(_selectedDateProvider.notifier).state = spToday(), child: const Text('Hoje')),
          ]),
        ),
        _DateStrip(selected: date, onPick: (d) => ref.read(_selectedDateProvider.notifier).state = d),
        if (viewAll && pros.length > 1)
          SizedBox(
            height: 52,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: BlyseSpace.s5, vertical: BlyseSpace.s2),
              children: [
                Padding(
                  padding: const EdgeInsets.only(right: BlyseSpace.s2),
                  child: ChoiceChip(label: const Text('Todos'), selected: proFilter == null, onSelected: (_) => ref.read(_proFilterProvider.notifier).state = null),
                ),
                for (final p in pros)
                  Padding(
                    padding: const EdgeInsets.only(right: BlyseSpace.s2),
                    child: ChoiceChip(label: Text(p.name), selected: proFilter == p.uid, onSelected: (_) => ref.read(_proFilterProvider.notifier).state = p.uid),
                  ),
              ],
            ),
          ),
        Expanded(
          child: day.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => Padding(padding: const EdgeInsets.all(BlyseSpace.s5), child: BlyseBanner(message: friendlyError(e, fallback: 'Não foi possível carregar a agenda.'), tone: BannerTone.danger)),
            data: (list) {
              final visible = list.where((a) => a.status != AppointmentStatus.cancelled).toList();
              if (visible.isEmpty) {
                return const EmptyState(icon: Icons.event_available_outlined, title: 'Nenhum atendimento neste dia');
              }
              final colors = {for (final p in pros) p.uid: _hex(p.colorHex)};
              return ListView.separated(
                padding: const EdgeInsets.fromLTRB(BlyseSpace.s5, BlyseSpace.s2, BlyseSpace.s5, 96),
                itemCount: visible.length,
                separatorBuilder: (_, __) => const SizedBox(height: BlyseSpace.s2),
                itemBuilder: (_, i) => _AppointmentCard(appt: visible[i], color: colors[visible[i].professionalUid] ?? BlyseColors.brandMagenta, company: company, me: me),
              );
            },
          ),
        ),
      ]),
    );
  }
}

class _DateStrip extends StatelessWidget {
  const _DateStrip({required this.selected, required this.onPick});
  final String selected;
  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context) {
    final start = addDaysIso(selected, -3);
    return SizedBox(
      height: 72,
      child: ListView.builder(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: BlyseSpace.s4),
        itemCount: 14,
        itemBuilder: (_, i) {
          final d = addDaysIso(start, i);
          final dt = parseIso(d);
          final sel = d == selected;
          return Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4),
            child: Semantics(
              selected: sel,
              button: true,
              label: '${weekdaysShort[dt.weekday - 1]} ${dt.day}/${dt.month}',
              child: InkWell(
                borderRadius: BorderRadius.circular(BlyseRadius.md),
                onTap: () => onPick(d),
                child: Container(
                  width: 52,
                  decoration: BoxDecoration(
                    color: sel ? BlyseColors.brandMagenta : BlyseColors.neutralWhite,
                    borderRadius: BorderRadius.circular(BlyseRadius.md),
                    border: Border.all(color: sel ? BlyseColors.brandMagenta : BlyseColors.neutralBorder),
                  ),
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                    Text(weekdaysShort[dt.weekday - 1], style: BlyseType.caption.copyWith(color: sel ? Colors.white : BlyseColors.neutralTextSecondary)),
                    Text('${dt.day}', style: BlyseType.h3.copyWith(color: sel ? Colors.white : BlyseColors.neutralText)),
                  ]),
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _AppointmentCard extends StatelessWidget {
  const _AppointmentCard({required this.appt, required this.color, required this.company, required this.me});
  final Appointment appt;
  final Color color;
  final MyCompany company;
  final String? me;

  @override
  Widget build(BuildContext context) {
    final (bg, label) = switch (appt.status) {
      AppointmentStatus.confirmed => (BlyseColors.feedbackSuccessBg, 'Confirmado'),
      AppointmentStatus.completed => (BlyseColors.neutralBg, 'Concluído'),
      AppointmentStatus.noShow => (BlyseColors.feedbackWarningBg, 'Faltou'),
      _ => (BlyseColors.brandTint, 'Agendado'),
    };
    return Material(
      color: bg,
      borderRadius: BorderRadius.circular(BlyseRadius.md),
      child: InkWell(
        borderRadius: BorderRadius.circular(BlyseRadius.md),
        onTap: () => showModalBottomSheet<void>(
          context: context,
          isScrollControlled: true,
          showDragHandle: true,
          builder: (_) => AppointmentSheet(appt: appt, company: company, me: me),
        ),
        child: Container(
          decoration: BoxDecoration(border: Border(left: BorderSide(color: color, width: 4))),
          padding: const EdgeInsets.all(BlyseSpace.s3),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            SizedBox(
              width: 56,
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(hhmm(appt.startMin), style: BlyseType.label),
                Text(hhmm(appt.endMin), style: BlyseType.caption.copyWith(color: BlyseColors.neutralTextSecondary)),
              ]),
            ),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(appt.clientName, style: BlyseType.h3),
                Text(appt.serviceNames.join(' + '), style: BlyseType.bodySm),
                Text(appt.professionalName, style: BlyseType.caption.copyWith(color: BlyseColors.neutralTextSecondary)),
              ]),
            ),
            Text(label, style: BlyseType.caption),
          ]),
        ),
      ),
    );
  }
}

/// Detalhes e ações do atendimento (confirmar, concluir, falta, cancelar).
class AppointmentSheet extends ConsumerStatefulWidget {
  const AppointmentSheet({super.key, required this.appt, required this.company, required this.me});
  final Appointment appt;
  final MyCompany company;
  final String? me;
  @override
  ConsumerState<AppointmentSheet> createState() => _AppointmentSheetState();
}

class _AppointmentSheetState extends ConsumerState<AppointmentSheet> {
  bool _busy = false;
  String? _error;

  Future<void> _set(AppointmentStatus to, String done, {String? reason}) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    final repo = ref.read(agendaRepositoryProvider);
    final messenger = ScaffoldMessenger.of(context);
    final nav = Navigator.of(context);
    try {
      await repo.setStatus(widget.company.companyId, widget.appt.id, to, reason: reason);
      nav.pop();
      messenger.showSnackBar(SnackBar(content: Text(done)));
    } catch (e) {
      if (mounted) setState(() => _error = friendlyError(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cancel() async {
    final reason = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cancelar atendimento?'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          const Text('O registro fica no histórico e o horário é liberado.'),
          const Gap(BlyseSpace.s3),
          TextField(controller: reason, decoration: const InputDecoration(labelText: 'Motivo (opcional)'), maxLength: 300),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Voltar')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: BlyseColors.feedbackDanger),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Cancelar atendimento'),
          ),
        ],
      ),
    );
    final text = reason.text;
    reason.dispose();
    if (ok ?? false) await _set(AppointmentStatus.cancelled, 'Atendimento cancelado.', reason: text);
  }

  @override
  Widget build(BuildContext context) {
    final a = widget.appt;
    final manage = widget.company.can('agenda.manage') || (a.professionalUid == widget.me && widget.company.can('agenda.manage_own'));
    final d = parseIso(a.date);
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(BlyseSpace.s5, 0, BlyseSpace.s5, BlyseSpace.s5),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(a.clientName, style: BlyseType.h2),
          if (a.clientPhone != null) Text(formatPhone(a.clientPhone), style: BlyseType.body.copyWith(color: BlyseColors.neutralTextSecondary)),
          const Gap(BlyseSpace.s3),
          Text('${weekdaysShort[d.weekday - 1]}, ${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')} · ${hhmm(a.startMin)}–${hhmm(a.endMin)}', style: BlyseType.label),
          Text('${a.serviceNames.join(' + ')} · ${brl(a.priceCents)}', style: BlyseType.body),
          Text('Com ${a.professionalName}${a.online ? ' · agendado online' : ''}', style: BlyseType.bodySm.copyWith(color: BlyseColors.neutralTextSecondary)),
          if (a.notes.isNotEmpty) ...[const Gap(BlyseSpace.s2), Text(a.notes, style: BlyseType.bodySm)],
          const Gap(BlyseSpace.s2),
          Text('Situação: ${a.status.label}', style: BlyseType.caption),
          if (_error != null) ...[const Gap(BlyseSpace.s3), BlyseBanner(message: _error!, tone: BannerTone.danger)],
          if (manage && a.status.isOpen) ...[
            const Gap(BlyseSpace.s4),
            if (a.status == AppointmentStatus.scheduled)
              BlyseButton(label: 'Confirmar', secondary: true, icon: Icons.check, loading: _busy, onPressed: () => _set(AppointmentStatus.confirmed, 'Atendimento confirmado.')),
            const Gap(BlyseSpace.s2),
            BlyseButton(label: 'Concluir atendimento', icon: Icons.done_all, loading: _busy, onPressed: () => _set(AppointmentStatus.completed, 'Atendimento concluído.')),
            const Gap(BlyseSpace.s2),
            Row(children: [
              Expanded(child: TextButton.icon(onPressed: _busy ? null : () => _set(AppointmentStatus.noShow, 'Falta registrada.'), icon: const Icon(Icons.person_off_outlined), label: const Text('Faltou'))),
              Expanded(
                child: TextButton.icon(
                  style: TextButton.styleFrom(foregroundColor: BlyseColors.feedbackDanger),
                  onPressed: _busy ? null : _cancel,
                  icon: const Icon(Icons.close),
                  label: const Text('Cancelar'),
                ),
              ),
            ]),
            Text('Para reagendar, use o painel web.', style: BlyseType.caption.copyWith(color: BlyseColors.neutralTextSecondary), textAlign: TextAlign.center),
          ],
          if (manage && a.status == AppointmentStatus.noShow)
            TextButton(onPressed: _busy ? null : () => _set(AppointmentStatus.scheduled, 'Falta desfeita.'), child: const Text('Desfazer falta')),
        ]),
      ),
    );
  }
}

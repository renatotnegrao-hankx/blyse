import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/validation.dart';
import 'repositories.dart';

// ------------------------------------------------------------------ modelos
enum AppointmentStatus {
  scheduled('Agendado'),
  confirmed('Confirmado'),
  completed('Concluído'),
  cancelled('Cancelado'),
  noShow('Faltou');

  const AppointmentStatus(this.label);
  final String label;

  String get wire => this == noShow ? 'no_show' : name;
  static AppointmentStatus parse(String? v) =>
      v == 'no_show' ? noShow : AppointmentStatus.values.firstWhere((s) => s.name == v, orElse: () => scheduled);
  bool get isOpen => this == scheduled || this == confirmed;
}

final class Appointment {
  const Appointment({
    required this.id,
    required this.clientId,
    required this.clientName,
    required this.clientPhone,
    required this.professionalUid,
    required this.professionalName,
    required this.serviceIds,
    required this.serviceNames,
    required this.date,
    required this.startMin,
    required this.endMin,
    required this.priceCents,
    required this.status,
    required this.notes,
    required this.online,
  });

  factory Appointment.fromDoc(DocumentSnapshot<Map<String, dynamic>> d) {
    final j = d.data()!;
    final services = ((j['services'] as List<dynamic>?) ?? const []).cast<Map<String, dynamic>>();
    return Appointment(
      id: d.id,
      clientId: j['clientId'] as String? ?? '',
      clientName: j['clientName'] as String? ?? '',
      clientPhone: j['clientPhone'] as String?,
      professionalUid: j['professionalUid'] as String? ?? '',
      professionalName: j['professionalName'] as String? ?? '',
      serviceIds: ((j['serviceIds'] as List<dynamic>?) ?? const []).cast<String>(),
      serviceNames: services.map((s) => s['name'] as String? ?? '').toList(growable: false),
      date: j['date'] as String? ?? '',
      startMin: (j['startMin'] as num?)?.toInt() ?? 0,
      endMin: (j['endMin'] as num?)?.toInt() ?? 0,
      priceCents: (j['priceCents'] as num?)?.toInt() ?? 0,
      status: AppointmentStatus.parse(j['status'] as String?),
      notes: j['notes'] as String? ?? '',
      online: j['source'] == 'online',
    );
  }

  final String id;
  final String clientId;
  final String clientName;
  final String? clientPhone;
  final String professionalUid;
  final String professionalName;
  final List<String> serviceIds;
  final List<String> serviceNames;
  final String date;
  final int startMin;
  final int endMin;
  final int priceCents;
  final AppointmentStatus status;
  final String notes;
  final bool online;
}

final class Professional {
  const Professional({required this.uid, required this.name, required this.colorHex, required this.active});
  factory Professional.fromDoc(DocumentSnapshot<Map<String, dynamic>> d) => Professional(
        uid: d.id,
        name: d.data()?['displayName'] as String? ?? '',
        colorHex: d.data()?['color'] as String? ?? '#D00072',
        active: (d.data()?['inAgenda'] as bool? ?? false) && (d.data()?['active'] as bool? ?? true),
      );
  final String uid;
  final String name;
  final String colorHex;
  final bool active;
}

final class ServiceItem {
  const ServiceItem({required this.id, required this.name, required this.durationMin, required this.priceCents, required this.professionalUids, required this.active});
  factory ServiceItem.fromDoc(DocumentSnapshot<Map<String, dynamic>> d) {
    final j = d.data()!;
    return ServiceItem(
      id: d.id,
      name: j['name'] as String? ?? '',
      durationMin: (j['durationMin'] as num?)?.toInt() ?? 0,
      priceCents: (j['priceCents'] as num?)?.toInt() ?? 0,
      professionalUids: ((j['professionalUids'] as List<dynamic>?) ?? const []).cast<String>(),
      active: j['active'] as bool? ?? false,
    );
  }
  final String id;
  final String name;
  final int durationMin;
  final int priceCents;
  final List<String> professionalUids;
  final bool active;

  bool doneBy(String uid) => professionalUids.isEmpty || professionalUids.contains(uid);
}

final class ClientItem {
  const ClientItem({required this.id, required this.name, required this.phone, required this.visits, required this.lastVisit, required this.notes, required this.preferences});
  factory ClientItem.fromDoc(DocumentSnapshot<Map<String, dynamic>> d) {
    final j = d.data()!;
    return ClientItem(
      id: d.id,
      name: j['name'] as String? ?? '',
      phone: j['phone'] as String?,
      visits: (j['visitsCount'] as num?)?.toInt() ?? 0,
      lastVisit: (j['lastVisitAt'] as Timestamp?)?.toDate(),
      notes: j['notes'] as String? ?? '',
      preferences: j['preferences'] as String? ?? '',
    );
  }
  final String id;
  final String name;
  final String? phone;
  final int visits;
  final DateTime? lastVisit;
  final String notes;
  final String preferences;
}

// ------------------------------------------------------------------ formatação
String hhmm(int min) => '${(min ~/ 60).toString().padLeft(2, '0')}:${(min % 60).toString().padLeft(2, '0')}';
String brl(int cents) {
  final v = (cents / 100).toStringAsFixed(2).split('.');
  final intPart = v[0].replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => '.');
  return 'R\$ $intPart,${v[1]}';
}

String formatPhone(String? digits) {
  final d = onlyDigits(digits ?? '');
  if (d.length == 11) return '(${d.substring(0, 2)}) ${d.substring(2, 7)}-${d.substring(7)}';
  if (d.length == 10) return '(${d.substring(0, 2)}) ${d.substring(2, 6)}-${d.substring(6)}';
  return d;
}

/// Data de hoje em São Paulo (UTC-3, sem horário de verão desde 2019) como AAAA-MM-DD.
String spToday([DateTime? now]) => isoDate((now ?? DateTime.now()).toUtc().subtract(const Duration(hours: 3)));
String isoDate(DateTime d) => '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
DateTime parseIso(String s) => DateTime.utc(int.parse(s.substring(0, 4)), int.parse(s.substring(5, 7)), int.parse(s.substring(8, 10)));
String addDaysIso(String s, int n) => isoDate(parseIso(s).add(Duration(days: n)));
const weekdaysShort = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']; // DateTime.weekday 1..7

// ------------------------------------------------------------------ repositório
final agendaRepositoryProvider = Provider(
  (ref) => AgendaRepository(ref.watch(firestoreProvider), ref.watch(functionsProvider)),
);

final class AgendaRepository {
  AgendaRepository(this._db, this._fn);
  final FirebaseFirestore _db;
  final FirebaseFunctions _fn;

  CollectionReference<Map<String, dynamic>> _col(String companyId, String name) => _db.collection('companies/$companyId/$name');

  /// Atendimentos do dia. Profissional sem "ver todos" consulta só os próprios (exigido pelas regras).
  Stream<List<Appointment>> watchDay(String companyId, String date, {String? onlyProfessional}) {
    Query<Map<String, dynamic>> q = _col(companyId, 'appointments').where('date', isEqualTo: date);
    if (onlyProfessional != null) q = q.where('professionalUid', isEqualTo: onlyProfessional);
    return q.snapshots().map((s) => s.docs.map(Appointment.fromDoc).toList()..sort((a, b) => a.startMin.compareTo(b.startMin)));
  }

  Stream<List<Professional>> watchProfessionals(String companyId) => _col(companyId, 'professionals')
      .snapshots()
      .map((s) => s.docs.map(Professional.fromDoc).where((p) => p.active).toList()..sort((a, b) => a.name.compareTo(b.name)));

  Stream<List<ServiceItem>> watchServices(String companyId) => _col(companyId, 'services')
      .snapshots()
      .map((s) => s.docs.map(ServiceItem.fromDoc).where((x) => x.active).toList()..sort((a, b) => a.name.compareTo(b.name)));

  Future<List<String>> availability(String companyId, String professionalUid, List<String> serviceIds, String date) async {
    final r = await _fn.httpsCallable('getAvailability').call<Map<String, dynamic>>({
      'companyId': companyId, 'professionalUid': professionalUid, 'serviceIds': serviceIds, 'date': date, 'stepMin': 15,
    });
    return ((r.data['slots'] as List<dynamic>?) ?? const []).cast<String>();
  }

  Future<void> create(String companyId, {required String clientId, required String professionalUid, required List<String> serviceIds, required String date, required String time, String notes = ''}) =>
      _fn.httpsCallable('createAppointment').call<dynamic>({
        'companyId': companyId, 'clientId': clientId, 'professionalUid': professionalUid, 'serviceIds': serviceIds,
        'date': date, 'time': time, 'notes': notes,
      });

  Future<void> setStatus(String companyId, String id, AppointmentStatus to, {String? reason}) =>
      _fn.httpsCallable('changeAppointmentStatus').call<dynamic>({'companyId': companyId, 'id': id, 'status': to.wire, 'reason': reason});

  // ---------------------------------------------------------------- clientes
  /// Busca por nome (prefixo) ou celular. Sem "ver todos", só clientes já atendidos.
  Future<List<ClientItem>> searchClients(String companyId, String term, {String? onlyProfessional}) async {
    final t = term.trim().toLowerCase();
    final col = _col(companyId, 'clients');
    QuerySnapshot<Map<String, dynamic>> snap;
    if (onlyProfessional != null) {
      snap = await col.where('professionalUids', arrayContains: onlyProfessional).orderBy('nameLower').limit(200).get();
      return snap.docs.where((d) => (d.data()['nameLower'] as String? ?? '').contains(t)).map(ClientItem.fromDoc).take(30).toList();
    }
    final digits = onlyDigits(term);
    if (digits.length >= 8) {
      snap = await col.where('phone', isEqualTo: digits).limit(5).get();
    } else if (t.isEmpty) {
      snap = await col.orderBy('nameLower').limit(50).get();
    } else {
      snap = await col.orderBy('nameLower').startAt([t]).endAt(['$t']).limit(30).get();
    }
    return snap.docs.where((d) => d.data()['active'] != false).map(ClientItem.fromDoc).toList();
  }

  Future<String> createClient(String companyId, String uid, {required String name, String? phone}) async {
    final clean = name.trim().replaceAll(RegExp(r'\s+'), ' ');
    final ref = await _col(companyId, 'clients').add({
      'name': clean, 'nameLower': clean.toLowerCase(), 'phone': (phone == null || onlyDigits(phone).isEmpty) ? null : onlyDigits(phone),
      'email': null, 'birthDate': null, 'birthMMDD': null, 'notes': '', 'preferences': '', 'tags': <String>[], 'source': 'staff',
      'consentAt': null, 'active': true, 'professionalUids': <String>[], 'visitsCount': 0, 'lastVisitAt': null,
      'createdAt': FieldValue.serverTimestamp(), 'updatedAt': FieldValue.serverTimestamp(), 'updatedBy': uid,
    });
    return ref.id;
  }

  Stream<ClientItem?> watchClient(String companyId, String id) =>
      _col(companyId, 'clients').doc(id).snapshots().map((d) => d.exists ? ClientItem.fromDoc(d) : null);

  Stream<List<Appointment>> watchClientHistory(String companyId, String clientId, {String? onlyProfessional}) {
    Query<Map<String, dynamic>> q = _col(companyId, 'appointments').where('clientId', isEqualTo: clientId);
    if (onlyProfessional != null) q = q.where('professionalUid', isEqualTo: onlyProfessional);
    return q.orderBy('startAt', descending: true).limit(50).snapshots().map((s) => s.docs.map(Appointment.fromDoc).toList());
  }
}

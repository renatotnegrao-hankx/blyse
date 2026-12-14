/// Perfis de acesso (espelham o enum public.member_role do banco).
enum MemberRole {
  owner('Proprietário(a)'),
  manager('Gerente'),
  receptionist('Recepcionista'),
  professional('Profissional'),
  finance('Financeiro');

  const MemberRole(this.label);
  final String label;

  static MemberRole parse(String v) => MemberRole.values.firstWhere((r) => r.name == v, orElse: () => MemberRole.professional);
}

enum CompanyKind { establishment, autonomous }

/// Vínculo do usuário logado com uma empresa (documento companies/{id}/members/{uid}).
final class MyCompany {
  const MyCompany({
    required this.companyId,
    required this.tradeName,
    required this.slug,
    required this.kind,
    required this.role,
    required this.status,
    required this.isProfessional,
    required this.perms,
  });

  factory MyCompany.fromMember(String companyId, Map<String, dynamic> j) => MyCompany(
        companyId: companyId,
        tradeName: j['companyName'] as String? ?? '',
        slug: j['companySlug'] as String? ?? '',
        kind: j['companyKind'] == 'autonomous' ? CompanyKind.autonomous : CompanyKind.establishment,
        role: MemberRole.parse(j['role'] as String? ?? ''),
        status: j['status'] as String? ?? 'suspended',
        isProfessional: j['isProfessional'] as bool? ?? false,
        perms: ((j['perms'] as List<dynamic>?) ?? const []).cast<String>().toSet(),
      );

  final String companyId;
  final String tradeName;
  final String slug;
  final CompanyKind kind;
  final MemberRole role;
  final String status;
  final bool isProfessional;
  final Set<String> perms;

  bool get isActive => status == 'active';

  /// Indicação para a interface; quem decide são as Security Rules e as Functions.
  bool can(String permission) => role == MemberRole.owner || perms.contains(permission);

  @override
  bool operator ==(Object other) => other is MyCompany && other.companyId == companyId && other.role == role && other.status == status;

  @override
  int get hashCode => Object.hash(companyId, role, status);
}

const specialties = <(String, String)>[
  ('cabelo', 'Cabelo'),
  ('barbearia', 'Barbearia'),
  ('manicure', 'Manicure'),
  ('pedicure', 'Pedicure'),
  ('podologia', 'Podologia'),
  ('estetica', 'Estética'),
  ('sobrancelhas', 'Sobrancelhas e cílios'),
  ('maquiagem', 'Maquiagem'),
  ('depilacao', 'Depilação'),
  ('massagem', 'Massagem'),
];

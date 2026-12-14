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

/// Empresa à qual o usuário logado tem acesso (RPC my_companies).
final class MyCompany {
  const MyCompany({
    required this.companyId,
    required this.tradeName,
    required this.slug,
    required this.kind,
    required this.role,
    required this.isProfessional,
    required this.membershipId,
  });

  factory MyCompany.fromJson(Map<String, dynamic> j) => MyCompany(
        companyId: j['company_id'] as String,
        tradeName: j['trade_name'] as String,
        slug: j['slug'] as String,
        kind: j['kind'] == 'autonomous' ? CompanyKind.autonomous : CompanyKind.establishment,
        role: MemberRole.parse(j['role'] as String),
        isProfessional: j['is_professional'] as bool? ?? false,
        membershipId: j['membership_id'] as String,
      );

  final String companyId;
  final String tradeName;
  final String slug;
  final CompanyKind kind;
  final MemberRole role;
  final bool isProfessional;
  final String membershipId;

  @override
  bool operator ==(Object other) => other is MyCompany && other.companyId == companyId && other.role == role;

  @override
  int get hashCode => Object.hash(companyId, role);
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

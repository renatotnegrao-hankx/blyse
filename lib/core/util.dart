import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:intl/intl.dart';

final FirebaseFirestore db = FirebaseFirestore.instance;
final FirebaseAuth auth = FirebaseAuth.instance;

/// Salão atual. Cada salão tem seus dados separados em barbearias/{id}/...
String barbeariaId = '';

/// Documento do salão (nome, logo, horários, dono e assinatura).
DocumentReference<Map<String, dynamic>> get configRef => db.collection('barbearias').doc(barbeariaId);

/// Coleção de dados do salão atual (agenda, estoque, financeiro...).
CollectionReference<Map<String, dynamic>> col(String nome) => configRef.collection(nome);

/// Perfil "profissional": quando preenchido, o app Pro mostra só a agenda e as comissões deste profissional.
String? meuProfissionalId;
bool get souBarbeiroApp => meuProfissionalId != null;

/// Profissional com a agenda de um salão aberto (a partir da área da profissional): enquanto estiver aberta,
/// a tela de entrada não pode limpar a profissional (senão a agenda tenta ler o salão inteiro).
bool barbeiroDentroDaBarbearia = false;

/// Limpa a profissional da sessão, exceto quando a profissional está dentro de um salão.
void limparProfissional() {
  if (!barbeiroDentroDaBarbearia) meuProfissionalId = null;
}

/// Agendamentos visíveis: o dono vê todos; a profissional só os dela (as regras do banco exigem esse filtro).
Query<Map<String, dynamic>> agendamentosQ() =>
    souBarbeiroApp ? col('agendamentos').where('profissionalId', isEqualTo: meuProfissionalId) : col('agendamentos');

/// Profissionais que aparecem para escolher (a profissional só vê a si mesmo).
bool profVisivel(Doc d) => d.data()['ativo'] != false && (!souBarbeiroApp || d.id == meuProfissionalId);

/// Convites de acesso para profissionais: convites/{e-mail} = salão + profissional.
CollectionReference<Map<String, dynamic>> get convitesRef => db.collection('convites');

/// Usuários (donos de salão e clientes) — coleção global.
CollectionReference<Map<String, dynamic>> get usersRef => db.collection('users');

/// ID do produto de assinatura do Blyse no Google Play.
const diasTeste = 30;

typedef Doc = QueryDocumentSnapshot<Map<String, dynamic>>;

const formasPagamento = ['Dinheiro', 'Pix', 'Cartão de débito', 'Cartão de crédito', 'Pago pelo app', 'Pacote', 'Outro'];

String brl(num? v) => NumberFormat.currency(locale: 'pt_BR', symbol: r'R$').format(v ?? 0);
String fmtData(DateTime d) => DateFormat('dd/MM/yyyy').format(d);
String fmtDataCurta(DateTime d) => DateFormat('dd/MM').format(d);
String fmtHora(DateTime d) => DateFormat('HH:mm').format(d);
String fmtDataHora(DateTime d) => DateFormat('dd/MM/yyyy HH:mm').format(d);
String fmtMes(DateTime d) {
  final s = DateFormat('MMMM yyyy', 'pt_BR').format(d);
  return s[0].toUpperCase() + s.substring(1);
}

String fmtNum(num v) {
  if (v == v.roundToDouble()) return v.toInt().toString();
  return NumberFormat('#,##0.###', 'pt_BR').format(v);
}

/// Aceita "29,90", "29.90", "1.234,56".
double parseNum(String s) {
  var t = s.trim().replaceAll('R\$', '').replaceAll(' ', '');
  if (t.isEmpty) return 0;
  if (t.contains(',')) {
    t = t.replaceAll('.', '').replaceAll(',', '.');
  }
  return double.tryParse(t) ?? 0;
}

DateTime? toDate(dynamic v) {
  if (v is Timestamp) return v.toDate();
  if (v is DateTime) return v;
  return null;
}

double toDouble(dynamic v) => v is num ? v.toDouble() : (v is String ? parseNum(v) : 0);
int toInt(dynamic v) => v is num ? v.toInt() : (v is String ? int.tryParse(v) ?? 0 : 0);
String str(dynamic v) => v == null ? '' : v.toString();

DateTime inicioDia(DateTime d) => DateTime(d.year, d.month, d.day);
DateTime inicioMes(DateTime d) => DateTime(d.year, d.month);
DateTime proximoMes(DateTime d) => DateTime(d.year, d.month + 1);
bool mesmoDia(DateTime a, DateTime b) => a.year == b.year && a.month == b.month && a.day == b.day;

/// Converte "09:30" em minutos desde meia-noite.
int hhmmParaMin(String s) {
  final p = s.split(':');
  if (p.length != 2) return 0;
  return (int.tryParse(p[0]) ?? 0) * 60 + (int.tryParse(p[1]) ?? 0);
}

String minParaHhmm(int m) => '${(m ~/ 60).toString().padLeft(2, '0')}:${(m % 60).toString().padLeft(2, '0')}';

T? primeiroOuNulo<T>(Iterable<T> it) => it.isEmpty ? null : it.first;

/// "Seg", "Ter"... para chips de data.
String fmtDiaSemana(DateTime d) => const ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'][d.weekday - 1];

/// Arredonda para centavos.
double r2(double v) => (v * 100).roundToDouble() / 100;


final _cadastroGarantido = <String>{};

/// Conta sem o documento users/{uid} (ex.: criada antes, por outro caminho, ou cadastro interrompido):
/// cria o cadastro básico de cliente para a entrada não ficar presa em "Preparando sua conta...".
/// Espera alguns segundos para não atropelar o cadastro que ainda está sendo gravado.
void garantirCadastroDaConta(User u) {
  if (!_cadastroGarantido.add(u.uid)) return;
  Future.delayed(const Duration(seconds: 4), () async {
    try {
      final ref = usersRef.doc(u.uid);
      if ((await ref.get()).exists) return;
      await ref.set({
        'nome': (u.displayName ?? '').trim(),
        'email': (u.email ?? '').toLowerCase(),
        'telefone': '',
        'role': 'cliente',
        'criadoEm': FieldValue.serverTimestamp(),
      });
    } catch (_) {
      _cadastroGarantido.remove(u.uid);
    }
  });
}

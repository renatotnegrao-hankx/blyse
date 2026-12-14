/// Validações puras compartilhadas pelos formulários do app.
/// Espelham apps/web/src/lib/validation.ts; o banco valida de novo (regra 15).
library;

String onlyDigits(String v) => v.replaceAll(RegExp(r'\D'), '');

String slugify(String input) {
  const from = 'áàâãäéèêëíìîïóòôõöúùûüçñ';
  const to = 'aaaaaeeeeiiiiooooouuuucn';
  final buf = StringBuffer();
  for (final ch in input.toLowerCase().split('')) {
    final i = from.indexOf(ch);
    buf.write(i >= 0 ? to[i] : ch);
  }
  var s = buf.toString().replaceAll(RegExp(r'[^a-z0-9]+'), '-').replaceAll(RegExp(r'^-+|-+$'), '');
  if (s.length > 48) s = s.substring(0, 48).replaceAll(RegExp(r'-+$'), '');
  return s;
}

bool isValidSlug(String s) => RegExp(r'^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$').hasMatch(s);

bool isValidEmail(String e) => RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(e.trim());

bool isValidPhone(String v) {
  final d = onlyDigits(v);
  return d.isEmpty || (d.length >= 10 && d.length <= 13);
}

/// Mensagem de problema da senha, ou null se estiver adequada.
String? passwordProblem(String pw) {
  if (pw.length < 8) return 'Use pelo menos 8 caracteres.';
  if (!RegExp('[A-Za-z]').hasMatch(pw) || !RegExp(r'\d').hasMatch(pw)) return 'Use letras e números.';
  return null;
}

/// CPF (11) ou CNPJ (14) com dígitos verificadores. Vazio é aceito (opcional).
bool isValidDocument(String raw) {
  final d = onlyDigits(raw);
  if (d.isEmpty) return true;
  if (RegExp(r'^(\d)\1+$').hasMatch(d)) return false;
  final n = d.split('').map(int.parse).toList();
  if (d.length == 11) {
    int calc(int len) {
      var sum = 0;
      for (var i = 0; i < len; i++) {
        sum += n[i] * (len + 1 - i);
      }
      final r = (sum * 10) % 11;
      return r == 10 ? 0 : r;
    }

    return calc(9) == n[9] && calc(10) == n[10];
  }
  if (d.length == 14) {
    int calc(int len) {
      final w = len == 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      var sum = 0;
      for (var i = 0; i < w.length; i++) {
        sum += w[i] * n[i];
      }
      final r = sum % 11;
      return r < 2 ? 0 : 11 - r;
    }

    return calc(12) == n[12] && calc(13) == n[13];
  }
  return false;
}

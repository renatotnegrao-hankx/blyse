import 'package:blyse/core/validation.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('slug', () {
    test('normaliza acentos e espaços', () {
      expect(slugify('  Salão Bela Star & Cia  '), 'salao-bela-star-cia');
      expect(isValidSlug(slugify('Salão Bela Star')), isTrue);
    });
    test('recusa inválidos', () {
      expect(isValidSlug('-abc'), isFalse);
      expect(isValidSlug('a'), isFalse);
    });
  });

  group('documento', () {
    test('CPF e CNPJ válidos', () {
      expect(isValidDocument('529.982.247-25'), isTrue);
      expect(isValidDocument('11.222.333/0001-81'), isTrue);
      expect(isValidDocument(''), isTrue);
    });
    test('dígitos errados e sequências', () {
      expect(isValidDocument('529.982.247-24'), isFalse);
      expect(isValidDocument('111.111.111-11'), isFalse);
    });
  });

  test('senha', () {
    expect(passwordProblem('abc'), isNotNull);
    expect(passwordProblem('abcdefgh'), isNotNull);
    expect(passwordProblem('blyse2026'), isNull);
  });
}

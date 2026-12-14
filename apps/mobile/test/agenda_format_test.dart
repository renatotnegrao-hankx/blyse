import 'package:blyse/data/agenda.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('horário e dinheiro', () {
    expect(hhmm(545), '09:05');
    expect(brl(8000), r'R$ 80,00');
    expect(brl(123456789), r'R$ 1.234.567,89');
  });

  test('datas em São Paulo', () {
    // 02:00 UTC de 15/12 ainda é 14/12 em São Paulo
    expect(spToday(DateTime.utc(2026, 12, 15, 2)), '2026-12-14');
    expect(addDaysIso('2026-12-31', 1), '2027-01-01');
  });

  test('telefone e situação', () {
    expect(formatPhone('11999990000'), '(11) 99999-0000');
    expect(AppointmentStatus.parse('no_show'), AppointmentStatus.noShow);
    expect(AppointmentStatus.noShow.wire, 'no_show');
    expect(AppointmentStatus.confirmed.isOpen, isTrue);
  });
}

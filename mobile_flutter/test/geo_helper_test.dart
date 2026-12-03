import 'package:flutter_test/flutter_test.dart';
import 'package:nongthinh_attendance/models/attendance_models.dart';

void main() {
  test('calculateHaversineMeters returns 0m for same coordinates and ~111m for 0.001 lat', () {
    expect(
      calculateHaversineMeters(10.8505, 106.7719, 10.8505, 106.7719),
      equals(0),
    );

    final dist = calculateHaversineMeters(10.8505, 106.7719, 10.8515, 106.7719);
    expect(dist, greaterThan(105));
    expect(dist, lessThan(115));
  });
}

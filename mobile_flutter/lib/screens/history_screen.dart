import 'package:flutter/material.dart';

import '../models/attendance_models.dart';
import '../services/api_client.dart';

class HistoryScreen extends StatefulWidget {
  const HistoryScreen({super.key});

  @override
  State<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends State<HistoryScreen> {
  final _api = ApiClient();
  late String _month;
  List<AttendanceRecordModel> _records = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    final vn = DateTime.now().toUtc().add(const Duration(hours: 7));
    _month = '${vn.year}-${vn.month.toString().padLeft(2, '0')}';
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final list = await _api.getMyAttendance(_month);
      if (mounted) setState(() => _records = list);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _shiftMonth(int delta) {
    final parts = _month.split('-').map(int.parse).toList();
    final d = DateTime(parts[0], parts[1] + delta, 1);
    setState(() {
      _month = '${d.year}-${d.month.toString().padLeft(2, '0')}';
    });
    _load();
  }

  @override
  Widget build(BuildContext context) {
    const brandGreen = Color(0xFF166534);

    double totalDays = 0;
    int lateDays = 0;
    double totalOt = 0;
    for (final r in _records) {
      if (r.statusCode == 'X' || r.statusCode == 'T') totalDays += 1;
      if (r.statusCode == 'X/2') totalDays += 0.5;
      if (r.statusCode == 'T') lateDays += 1;
      totalOt += r.otHours;
    }

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              IconButton(
                onPressed: () => _shiftMonth(-1),
                icon: const Icon(Icons.chevron_left),
              ),
              Text(
                'Tháng $_month',
                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              IconButton(
                onPressed: () => _shiftMonth(1),
                icon: const Icon(Icons.chevron_right),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(child: _kpiCard('Ngày công', '$totalDays', brandGreen)),
              const SizedBox(width: 8),
              Expanded(child: _kpiCard('Đi trễ (T)', '$lateDays', Colors.amber.shade800)),
              const SizedBox(width: 8),
              Expanded(child: _kpiCard('Tổng OT', '${totalOt}h', Colors.blue.shade700)),
            ],
          ),
          const SizedBox(height: 16),
          if (_loading)
            const Padding(
              padding: EdgeInsets.all(32),
              child: Center(child: CircularProgressIndicator(color: brandGreen)),
            )
          else if (_records.isEmpty)
            const Padding(
              padding: EdgeInsets.all(32),
              child: Center(
                child: Text(
                  'Chưa có dữ liệu chấm công trong tháng này.',
                  style: TextStyle(color: Colors.black45),
                ),
              ),
            )
          else
            ..._records.map(
              (r) => Card(
                margin: const EdgeInsets.only(bottom: 10),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                child: ListTile(
                  title: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        r.workDate,
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(
                          color: const Color(0xFFDCFCE7),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          '${r.statusCode} · ${r.source}',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                            color: brandGreen,
                          ),
                        ),
                      ),
                    ],
                  ),
                  subtitle: Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Vào: ${r.checkInTime ?? "--:--"} · Ra: ${r.checkOutTime ?? "--:--"}'
                          '${r.otHours > 0 ? " · OT: ${r.otHours}h" : ""}',
                        ),
                        Text(
                          r.actualBranchName ?? '',
                          style: const TextStyle(fontSize: 12, color: Colors.black54),
                        ),
                        if (r.note != null && r.note!.isNotEmpty)
                          Text(
                            'Ghi chú: ${r.note}',
                            style: const TextStyle(fontSize: 12, fontStyle: FontStyle.italic),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _kpiCard(String label, String value, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: Colors.black12),
      ),
      child: Column(
        children: [
          Text(label, style: const TextStyle(fontSize: 11, color: Colors.black54)),
          const SizedBox(height: 4),
          Text(
            value,
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: color),
          ),
        ],
      ),
    );
  }
}

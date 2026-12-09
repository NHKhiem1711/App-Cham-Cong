import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';

import '../models/attendance_models.dart';
import '../services/api_client.dart';

class CheckInScreen extends StatefulWidget {
  const CheckInScreen({super.key});

  @override
  State<CheckInScreen> createState() => _CheckInScreenState();
}

class _CheckInScreenState extends State<CheckInScreen> {
  final _api = ApiClient();
  final _noteCtrl = TextEditingController();
  final _picker = ImagePicker();

  UserModel? _me;
  List<BranchModel> _branches = [];
  int? _selectedBranchId;
  AttendanceRecordModel? _todayRecord;

  double? _gpsLat;
  double? _gpsLng;
  bool _isMockLocation = false;
  bool _fetchingGps = false;
  String _gpsMessage = 'Đang lấy tọa độ GPS...';
  File? _photoFile;
  bool _showExtras = false;

  bool _loading = true;
  bool _submitting = false;
  String? _feedback;
  bool _feedbackOk = true;

  Timer? _clockTimer;
  DateTime _now = DateTime.now();

  @override
  void initState() {
    super.initState();
    _clockTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() => _now = DateTime.now());
    });
    _loadData();
    _fetchGps();
  }

  @override
  void dispose() {
    _clockTimer?.cancel();
    _noteCtrl.dispose();
    super.dispose();
  }

  String _vnDateString(DateTime dt) {
    final vn = dt.toUtc().add(const Duration(hours: 7));
    final y = vn.year.toString().padLeft(4, '0');
    final m = vn.month.toString().padLeft(2, '0');
    final d = vn.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
  }

  String _vnTimeString(DateTime dt) {
    final vn = dt.toUtc().add(const Duration(hours: 7));
    final h = vn.hour.toString().padLeft(2, '0');
    final m = vn.minute.toString().padLeft(2, '0');
    final s = vn.second.toString().padLeft(2, '0');
    return '$h:$m:$s';
  }

  Future<void> _loadData() async {
    setState(() => _loading = true);
    try {
      final today = _vnDateString(DateTime.now());
      final month = today.substring(0, 7);
      final results = await Future.wait([
        _api.getMe(),
        _api.getBranches(),
        _api.getMyAttendance(month),
      ]);
      final me = results[0] as UserModel;
      final branches = results[1] as List<BranchModel>;
      final history = results[2] as List<AttendanceRecordModel>;

      AttendanceRecordModel? todayRec;
      for (final r in history) {
        if (r.workDate == today) {
          todayRec = r;
          break;
        }
      }

      if (mounted) {
        setState(() {
          _me = me;
          _branches = branches;
          _selectedBranchId ??= me.defaultBranchId;
          _todayRecord = todayRec;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _feedbackOk = false;
          _feedback = e.toString();
        });
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _fetchGps({bool showToast = false}) async {
    if (_fetchingGps) return;
    setState(() {
      _fetchingGps = true;
      _gpsMessage = 'Đang lấy tọa độ GPS...';
    });
    try {
      if (showToast) {
        try {
          final latestBranches = await _api.getBranches();
          if (mounted && latestBranches.isNotEmpty) {
            setState(() => _branches = latestBranches);
          }
        } catch (_) {}
      }

      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        if (mounted) {
          setState(() => _gpsMessage = 'Vui lòng bật GPS trên máy');
          if (showToast) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(content: Text('Vui lòng bật GPS trên điện thoại')),
            );
          }
        }
        return;
      }
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied ||
          perm == LocationPermission.deniedForever) {
        if (mounted) {
          setState(() => _gpsMessage = 'Ứng dụng chưa được cấp quyền GPS');
          if (showToast) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(content: Text('Ứng dụng chưa được cấp quyền GPS')),
            );
          }
        }
        return;
      }

      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 10),
        ),
      );
      if (mounted) {
        final coordText =
            '${pos.latitude.toStringAsFixed(5)}, ${pos.longitude.toStringAsFixed(5)}';
        setState(() {
          _gpsLat = pos.latitude;
          _gpsLng = pos.longitude;
          _isMockLocation = pos.isMocked;
          _gpsMessage = pos.isMocked
              ? 'CẢNH BÁO: Phát hiện giả lập GPS (Fake GPS)!'
              : 'GPS: $coordText';
        });
        if (showToast) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                pos.isMocked
                    ? 'Phát hiện bật Fake GPS! Vui lòng tắt để chấm công hợp lệ.'
                    : 'Đã cập nhật GPS: $coordText',
              ),
              backgroundColor:
                  pos.isMocked ? Colors.red.shade700 : const Color(0xFF166534),
              duration: const Duration(seconds: 2),
            ),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        setState(() => _gpsMessage = 'Không lấy được GPS: $e');
        if (showToast) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text('Không lấy được GPS: $e'),
              backgroundColor: Colors.red.shade700,
            ),
          );
        }
      }
    } finally {
      if (mounted) setState(() => _fetchingGps = false);
    }
  }

  Future<void> _pickPhoto(ImageSource source) async {
    final picked = await _picker.pickImage(
      source: source,
      imageQuality: 75,
      maxWidth: 1280,
    );
    if (picked != null && mounted) {
      setState(() => _photoFile = File(picked.path));
    }
  }

  BranchModel? get _activeBranch {
    for (final b in _branches) {
      if (b.id == _selectedBranchId) return b;
    }
    return null;
  }

  int? get _distanceMeters {
    final b = _activeBranch;
    if (b == null || _gpsLat == null || _gpsLng == null) return null;
    return calculateHaversineMeters(_gpsLat!, _gpsLng!, b.latitude, b.longitude);
  }

  Future<void> _openBranchPicker() async {
    if (_branches.isEmpty) return;
    final picked = await showModalBottomSheet<int>(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Chọn chi nhánh chấm công',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 12),
            ..._branches.map(
              (b) => ListTile(
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                selected: b.id == _selectedBranchId,
                selectedTileColor: const Color(0xFFF0FDF4),
                title: Text(b.name, style: const TextStyle(fontWeight: FontWeight.bold)),
                subtitle: Text('${b.code} · Bán kính ${b.radiusMeters}m'),
                trailing: b.id == _selectedBranchId
                    ? const Icon(Icons.check_circle, color: Color(0xFF166534))
                    : null,
                onTap: () => Navigator.pop(ctx, b.id),
              ),
            ),
          ],
        ),
      ),
    );
    if (picked != null && mounted) {
      setState(() => _selectedBranchId = picked);
    }
  }

  Future<void> _handlePrimaryFingerprintTap() async {
    if (_submitting) return;
    if (_todayRecord != null && _todayRecord!.checkOutTime != null) return;

    if (_todayRecord != null && _todayRecord!.checkOutTime == null) {
      if (_isMockLocation) {
        setState(() {
          _feedbackOk = false;
          _feedback =
              'Phát hiện điện thoại đang bật giả lập vị trí (Fake GPS). Vui lòng tắt Fake GPS rồi bấm Định vị lại.';
        });
        return;
      }
      if (_gpsLat == null || _gpsLng == null) {
        setState(() {
          _feedbackOk = false;
          _feedback = 'Chưa có tọa độ GPS để chấm công ra. Hãy bấm "Định vị" để lấy vị trí hiện tại.';
        });
        return;
      }

      setState(() {
        _submitting = true;
        _feedback = null;
      });
      try {
        final rec = await _api.checkOut(
          gpsLat: _gpsLat!,
          gpsLng: _gpsLng!,
          isMockLocation: _isMockLocation,
          note: _noteCtrl.text,
          photoFile: _photoFile,
        );
        if (mounted) {
          setState(() {
            _todayRecord = rec;
            _photoFile = null;
            _noteCtrl.clear();
            _feedbackOk = true;
            _feedback = 'Chấm công RA CA thành công lúc ${rec.checkOutTime}!';
          });
        }
      } catch (e) {
        if (mounted) {
          setState(() {
            _feedbackOk = false;
            _feedback = e.toString();
          });
        }
      } finally {
        if (mounted) setState(() => _submitting = false);
      }
      return;
    }

    if (_selectedBranchId == null) return;
    if (_isMockLocation) {
      setState(() {
        _feedbackOk = false;
        _feedback =
            'Phát hiện điện thoại đang bật giả lập vị trí (Fake GPS). Vui lòng tắt Fake GPS rồi bấm Định vị lại.';
      });
      return;
    }
    if (_gpsLat == null || _gpsLng == null) {
      setState(() {
        _feedbackOk = false;
        _feedback = 'Chưa có tọa độ GPS. Hãy bấm "Định vị" để lấy vị trí hiện tại.';
      });
      return;
    }

    setState(() {
      _submitting = true;
      _feedback = null;
    });
    try {
      final rec = await _api.checkIn(
        actualBranchId: _selectedBranchId!,
        gpsLat: _gpsLat!,
        gpsLng: _gpsLng!,
        isMockLocation: _isMockLocation,
        note: _noteCtrl.text,
        photoFile: _photoFile,
      );
      if (mounted) {
        setState(() {
          _todayRecord = rec;
          _photoFile = null;
          _noteCtrl.clear();
          _feedbackOk = true;
          _feedback = 'Chấm công VÀO CA thành công lúc ${rec.checkInTime} (${rec.statusCode})!';
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _feedbackOk = false;
          _feedback = e.toString();
        });
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    const brandGreen = Color(0xFF166534);
    const brandDark = Color(0xFF0E5A31);

    if (_loading) {
      return const Center(child: CircularProgressIndicator(color: brandGreen));
    }

    final branch = _activeBranch;
    final dist = _distanceMeters;
    final withinRadius =
        (dist != null && branch != null) ? dist <= branch.radiusMeters : null;

    final isCheckedIn = _todayRecord != null && _todayRecord!.checkOutTime == null;
    final isCompleted = _todayRecord != null && _todayRecord!.checkOutTime != null;

    return RefreshIndicator(
      onRefresh: () async {
        await _loadData();
        await _fetchGps();
      },
      child: ListView(
        padding: EdgeInsets.zero,
        children: [
          // Curved Deep Green Header
          Container(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 22),
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [brandDark, brandGreen],
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
              ),
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(30)),
            ),
            child: Column(
              children: [
                if (_me != null)
                  Row(
                    children: [
                      CircleAvatar(
                        radius: 22,
                        backgroundColor: Colors.white24,
                        child: Text(
                          _me!.fullName.isNotEmpty
                              ? _me!.fullName.substring(0, 1).toUpperCase()
                              : 'N',
                          style: const TextStyle(
                            color: Colors.white,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Xin chào, chúc ngày làm việc hiệu quả!',
                              style: TextStyle(color: Color(0xFFD1FAE5), fontSize: 11),
                            ),
                            Text(
                              _me!.fullName,
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 16,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            Text(
                              '${_me!.empCode} • ${_me!.department}',
                              style: const TextStyle(color: Color(0xFFBBF7D0), fontSize: 11),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: Colors.white24),
                  ),
                  child: Row(
                    children: [
                      const CircleAvatar(
                        radius: 16,
                        backgroundColor: Colors.white,
                        child: Icon(Icons.location_on, color: brandGreen, size: 18),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'CHI NHÁNH CHẤM CÔNG',
                              style: TextStyle(color: Color(0xFFBBF7D0), fontSize: 10),
                            ),
                            Text(
                              branch?.name ?? 'Đang tải...',
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.bold,
                                fontSize: 14,
                              ),
                            ),
                          ],
                        ),
                      ),
                      if (_todayRecord == null)
                        TextButton(
                          onPressed: _openBranchPicker,
                          style: TextButton.styleFrom(
                            backgroundColor: Colors.white24,
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            minimumSize: Size.zero,
                          ),
                          child: const Text('Đổi điểm', style: TextStyle(fontSize: 12)),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  _vnTimeString(_now),
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 36,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 2,
                  ),
                ),
                Text(
                  'Ngày ${_vnDateString(_now)}',
                  style: const TextStyle(color: Color(0xFFBBF7D0), fontSize: 12),
                ),
              ],
            ),
          ),

          // White GPS Status Card (no negative Transform offset so touch hit-testing always works)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
            child: Column(
              children: [
                Card(
                  elevation: 3,
                  clipBehavior: Clip.antiAlias,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: InkWell(
                    onTap: _fetchingGps ? null : () => _fetchGps(showToast: true),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      child: Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: const Color(0xFFDCFCE7),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: const Icon(Icons.my_location, color: brandGreen, size: 20),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  branch?.wifiSsid != null
                                      ? 'GPS · ${branch!.wifiSsid}'
                                      : 'Xác thực GPS',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.bold,
                                    fontSize: 13,
                                  ),
                                ),
                                Text(
                                  _fetchingGps
                                      ? 'Đang lấy tọa độ GPS...'
                                      : _isMockLocation
                                          ? 'Phát hiện Fake GPS — không thể chấm công!'
                                          : (dist != null && branch != null
                                              ? '${withinRadius == true ? "Hợp lệ" : "Ngoài vùng"} • Cách ${dist}m (${branch.radiusMeters}m)'
                                              : _gpsMessage),
                                  style: TextStyle(
                                    fontSize: 11,
                                    color: _isMockLocation ? Colors.red.shade700 : Colors.black54,
                                    fontWeight: _isMockLocation ? FontWeight.bold : FontWeight.normal,
                                  ),
                                ),
                                if (!_fetchingGps && _gpsLat != null && _gpsLng != null)
                                  Text(
                                    '${_gpsLat!.toStringAsFixed(5)}, ${_gpsLng!.toStringAsFixed(5)}',
                                    style: const TextStyle(fontSize: 10, color: Colors.black38),
                                  ),
                              ],
                            ),
                          ),
                          TextButton(
                            onPressed: _fetchingGps ? null : () => _fetchGps(showToast: true),
                            style: TextButton.styleFrom(
                              backgroundColor: withinRadius == true
                                  ? const Color(0xFFDCFCE7)
                                  : Colors.amber.shade100,
                              foregroundColor: withinRadius == true
                                  ? brandGreen
                                  : Colors.amber.shade900,
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                              minimumSize: Size.zero,
                            ),
                            child: _fetchingGps
                                ? const SizedBox(
                                    width: 14,
                                    height: 14,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: brandGreen,
                                    ),
                                  )
                                : Text(
                                    withinRadius == true ? 'GPS OK' : 'Định vị',
                                    style: const TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),

                  if (_feedback != null) ...[
                    const SizedBox(height: 8),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: _feedbackOk ? Colors.green.shade50 : Colors.red.shade50,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(
                          color: _feedbackOk ? Colors.green.shade200 : Colors.red.shade200,
                        ),
                      ),
                      child: Text(
                        _feedback!,
                        style: TextStyle(
                          color: _feedbackOk ? Colors.green.shade900 : Colors.red.shade800,
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],

                  const SizedBox(height: 20),

                  // CENTERPIECE CIRCULAR FINGERPRINT BUTTON
                  GestureDetector(
                    onTap: (_submitting || isCompleted) ? null : _handlePrimaryFingerprintTap,
                    child: Container(
                      width: 176,
                      height: 176,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: LinearGradient(
                          colors: isCompleted
                              ? [const Color(0xFF16A34A), brandGreen]
                              : isCheckedIn
                                  ? [Colors.amber.shade600, Colors.amber.shade900]
                                  : [const Color(0xFF157A44), brandDark],
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                        ),
                        border: Border.all(color: Colors.white, width: 6),
                        boxShadow: [
                          BoxShadow(
                            color: (isCheckedIn ? Colors.amber : brandGreen)
                                .withValues(alpha: 0.35),
                            blurRadius: 24,
                            offset: const Offset(0, 10),
                          ),
                        ],
                      ),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            isCompleted ? Icons.check_circle_outline : Icons.fingerprint,
                            color: Colors.white,
                            size: 50,
                          ),
                          const SizedBox(height: 6),
                          Text(
                            _submitting
                                ? 'ĐANG XỬ LÝ'
                                : isCompleted
                                    ? 'HOÀN THÀNH'
                                    : isCheckedIn
                                        ? 'CHẤM CÔNG\nRA CA'
                                        : 'CHẤM CÔNG\nVÀO CA',
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 15,
                              fontWeight: FontWeight.w800,
                              height: 1.2,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            isCompleted ? 'Hẹn gặp lại ngày mai' : '1 chạm xác nhận',
                            style: const TextStyle(color: Colors.white70, fontSize: 11),
                          ),
                        ],
                      ),
                    ),
                  ),

                  const SizedBox(height: 22),

                  // 2-Column Today's Time Card
                  Card(
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(18),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              children: [
                                const Text(
                                  'GIỜ VÀO HÔM NAY',
                                  style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.bold,
                                    color: Colors.black45,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  _todayRecord?.checkInTime ?? '--:--',
                                  style: const TextStyle(
                                    fontSize: 22,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                Text(
                                  _todayRecord?.checkInTime != null
                                      ? 'Ký hiệu: ${_todayRecord!.statusCode}'
                                      : 'Chưa chấm',
                                  style: TextStyle(
                                    fontSize: 11,
                                    color: _todayRecord?.checkInTime != null
                                        ? brandGreen
                                        : Colors.black38,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Container(width: 1, height: 48, color: Colors.black12),
                          Expanded(
                            child: Column(
                              children: [
                                const Text(
                                  'GIỜ RA HÔM NAY',
                                  style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.bold,
                                    color: Colors.black45,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  _todayRecord?.checkOutTime ?? '--:--',
                                  style: const TextStyle(
                                    fontSize: 22,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                Text(
                                  _todayRecord?.checkOutTime != null
                                      ? 'Đã chấm ra'
                                      : 'Chưa chấm',
                                  style: TextStyle(
                                    fontSize: 11,
                                    color: _todayRecord?.checkOutTime != null
                                        ? brandGreen
                                        : Colors.black38,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),

                  const SizedBox(height: 12),

                  // Quick Driver Photo & Note Buttons
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => _pickPhoto(ImageSource.camera),
                          icon: const Icon(Icons.camera_alt, size: 18),
                          label: Text(_photoFile != null ? 'Đã có ảnh' : 'Chụp ảnh'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => setState(() => _showExtras = !_showExtras),
                          icon: const Icon(Icons.edit_note, size: 18),
                          label: const Text('Ghi chú'),
                        ),
                      ),
                    ],
                  ),

                  if (_photoFile != null && !isCompleted) ...[
                    const SizedBox(height: 10),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(14),
                      child: Image.file(
                        _photoFile!,
                        height: 130,
                        width: double.infinity,
                        fit: BoxFit.cover,
                      ),
                    ),
                  ],

                  if (_showExtras) ...[
                    const SizedBox(height: 10),
                    TextField(
                      controller: _noteCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Ghi chú (VD: Giao hàng cảng Cát Lái...)',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                  ],
                ],
              ),
            ),
        ],
      ),
    );
  }
}

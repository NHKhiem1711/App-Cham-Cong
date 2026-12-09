import 'dart:io';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../config/app_config.dart';
import '../models/attendance_models.dart';
import '../services/api_client.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final _api = ApiClient();
  final _picker = ImagePicker();

  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _dobCtrl = TextEditingController();
  final _addressCtrl = TextEditingController();

  final _currPassCtrl = TextEditingController();
  final _newPassCtrl = TextEditingController();
  final _confirmPassCtrl = TextEditingController();

  ProfileResponseModel? _profile;
  String _baseUrl = AppConfig.defaultBaseUrl;
  bool _loading = true;
  bool _savingProfile = false;
  bool _savingPass = false;
  bool _uploadingAvatar = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    _dobCtrl.dispose();
    _addressCtrl.dispose();
    _currPassCtrl.dispose();
    _newPassCtrl.dispose();
    _confirmPassCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final baseUrl = await AppConfig.getBaseUrl();
      final data = await _api.getProfile();
      if (mounted) {
        setState(() {
          _baseUrl = baseUrl;
          _profile = data;
          _nameCtrl.text = data.user.fullName;
          _phoneCtrl.text = data.user.phone ?? '';
          _dobCtrl.text = data.user.dateOfBirth ?? '';
          _addressCtrl.text = data.user.address ?? '';
        });
      }
    } catch (e) {
      _showSnack(e.toString(), ok: false);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _showSnack(String text, {bool ok = true}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(text),
        backgroundColor: ok ? const Color(0xFF166534) : Colors.red.shade700,
      ),
    );
  }

  Future<void> _pickAndUploadAvatar(ImageSource source) async {
    final picked = await _picker.pickImage(
      source: source,
      imageQuality: 80,
      maxWidth: 800,
    );
    if (picked == null) return;
    setState(() => _uploadingAvatar = true);
    try {
      final updated = await _api.uploadAvatar(File(picked.path));
      if (mounted && _profile != null) {
        setState(() {
          _profile = ProfileResponseModel(
            user: updated,
            monthlySummary: _profile!.monthlySummary,
          );
        });
      }
      _showSnack('Đã cập nhật ảnh đại diện!');
    } catch (e) {
      _showSnack(e.toString(), ok: false);
    } finally {
      if (mounted) setState(() => _uploadingAvatar = false);
    }
  }

  Future<void> _saveProfile() async {
    setState(() => _savingProfile = true);
    try {
      final updated = await _api.updateProfile(
        fullName: _nameCtrl.text,
        phone: _phoneCtrl.text,
        address: _addressCtrl.text,
        dateOfBirth: _dobCtrl.text,
      );
      if (mounted && _profile != null) {
        setState(() {
          _profile = ProfileResponseModel(
            user: updated,
            monthlySummary: _profile!.monthlySummary,
          );
        });
      }
      _showSnack('Đã lưu thông tin hồ sơ!');
    } catch (e) {
      _showSnack(e.toString(), ok: false);
    } finally {
      if (mounted) setState(() => _savingProfile = false);
    }
  }

  Future<void> _changePassword() async {
    if (_newPassCtrl.text.length < 6) {
      _showSnack('Mật khẩu mới phải từ 6 ký tự trở lên', ok: false);
      return;
    }
    if (_newPassCtrl.text != _confirmPassCtrl.text) {
      _showSnack('Mật khẩu xác nhận không khớp', ok: false);
      return;
    }
    setState(() => _savingPass = true);
    try {
      await _api.changePassword(
        currentPassword: _currPassCtrl.text,
        newPassword: _newPassCtrl.text,
      );
      _currPassCtrl.clear();
      _newPassCtrl.clear();
      _confirmPassCtrl.clear();
      _showSnack('Đổi mật khẩu thành công!');
    } catch (e) {
      _showSnack(e.toString(), ok: false);
    } finally {
      if (mounted) setState(() => _savingPass = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    const brandGreen = Color(0xFF166534);
    const brandDark = Color(0xFF14532D);

    if (_loading || _profile == null) {
      return const Center(child: CircularProgressIndicator(color: brandGreen));
    }

    final user = _profile!.user;
    final summary = _profile!.monthlySummary;
    final avatarFullUrl =
        (user.avatarUrl != null && user.avatarUrl!.isNotEmpty)
            ? '$_baseUrl${user.avatarUrl}'
            : null;

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // Hero Card
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [brandGreen, brandDark],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.circular(22),
            ),
            child: Column(
              children: [
                Stack(
                  alignment: Alignment.bottomRight,
                  children: [
                    CircleAvatar(
                      radius: 40,
                      backgroundColor: Colors.white24,
                      backgroundImage:
                          avatarFullUrl != null ? NetworkImage(avatarFullUrl) : null,
                      child: avatarFullUrl == null
                          ? Text(
                              user.fullName.isNotEmpty
                                  ? user.fullName.substring(0, 1).toUpperCase()
                                  : 'N',
                              style: const TextStyle(
                                fontSize: 28,
                                fontWeight: FontWeight.bold,
                                color: Colors.white,
                              ),
                            )
                          : null,
                    ),
                    InkWell(
                      onTap: _uploadingAvatar
                          ? null
                          : () => _pickAndUploadAvatar(ImageSource.gallery),
                      child: Container(
                        padding: const EdgeInsets.all(6),
                        decoration: const BoxDecoration(
                          color: Colors.white,
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(Icons.camera_alt, size: 16, color: brandGreen),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  user.fullName,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 19,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  '${user.empCode} · ${user.position ?? user.department}',
                  style: const TextStyle(color: Color(0xFFBBF7D0), fontSize: 13),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: _statBox('Công ${summary.month}', '${summary.payableDays} ngày'),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _statBox('Đi trễ', '${summary.lateDays} lần'),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _statBox('OT', '${summary.totalOtHours}h'),
                    ),
                  ],
                ),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // Company Payroll Breakdown Card (matching BCC VÀ LƯƠNG THÁNG 11)
          Card(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Phiếu tạm tính lương tháng ${summary.month}',
                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                  ),
                  const Divider(height: 20),
                  _infoRow('Tiền ngày công (${summary.payableDays} ngày)', _formatVnd(summary.basePay)),
                  if (summary.holidayPay > 0)
                    _infoRow('Làm ngày lễ X2 (${summary.holidayWorkDays} ngày)', '+${_formatVnd(summary.holidayPay)}'),
                  _infoRow('Tăng ca (${summary.totalOtHours}h × 60k)', '+${_formatVnd(summary.otPay)}'),
                  if (summary.mondayBonus > 0)
                    _infoRow('Thưởng đi làm Thứ 2 (+50k/ng)', '+${_formatVnd(summary.mondayBonus)}'),
                  if (summary.totalAllowances > summary.mondayBonus)
                    _infoRow(
                      'Phụ cấp khác',
                      '+${_formatVnd(summary.totalAllowances - summary.mondayBonus)}',
                    ),
                  if (summary.mondayAbsencePenalty > 0)
                    _infoRow('Phạt nghỉ Thứ 2 (-100k/ng)', '-${_formatVnd(summary.mondayAbsencePenalty)}'),
                  if (summary.excessAbsencePenalty > 0)
                    _infoRow('Phạt nghỉ >2 ngày (-60k/ng)', '-${_formatVnd(summary.excessAbsencePenalty)}'),
                  if (summary.insuranceDeduction > 0)
                    _infoRow('Khấu trừ BHXH (10.5%)', '-${_formatVnd(summary.insuranceDeduction)}'),
                  if (summary.salaryAdvance > 0)
                    _infoRow('Lương tạm ứng', '-${_formatVnd(summary.salaryAdvance)}'),
                  if (summary.debtDeduction > 0)
                    _infoRow('Trừ nợ công ty', '-${_formatVnd(summary.debtDeduction)}'),
                  const Divider(height: 18),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'Thực lãnh tạm tính',
                        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                      ),
                      Text(
                        _formatVnd(summary.netSalary),
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 16,
                          color: brandGreen,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),

          const SizedBox(height: 14),

          // Work Info Card
          Card(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Thông tin công tác',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                  ),
                  const Divider(height: 20),
                  _infoRow('Bộ phận', user.department),
                  _infoRow('Chi nhánh', user.defaultBranchName ?? '—'),
                  _infoRow(
                    'Ca làm việc',
                    user.defaultShift != null
                        ? '${user.defaultShift!.name} (${user.defaultShift!.startTime}–${user.defaultShift!.endTime})'
                        : '—',
                  ),
                  _infoRow('Ngày vào làm', user.joinDate ?? 'Chưa cập nhật'),
                  _infoRow('Đơn giá ngày', '${user.dailyWage} ₫'),
                ],
              ),
            ),
          ),

          const SizedBox(height: 14),

          // Personal Info Form
          Card(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Thông tin cá nhân',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _nameCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Họ và tên',
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _phoneCtrl,
                    keyboardType: TextInputType.phone,
                    decoration: const InputDecoration(
                      labelText: 'Số điện thoại',
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _dobCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Ngày sinh (YYYY-MM-DD)',
                      hintText: '1996-08-15',
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _addressCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Địa chỉ liên hệ',
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 14),
                  FilledButton.icon(
                    onPressed: _savingProfile ? null : _saveProfile,
                    style: FilledButton.styleFrom(
                      backgroundColor: brandGreen,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                    icon: const Icon(Icons.save, size: 18),
                    label: Text(_savingProfile ? 'Đang lưu...' : 'Lưu thông tin hồ sơ'),
                  ),
                ],
              ),
            ),
          ),

          const SizedBox(height: 14),

          // Change Password Form
          Card(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Đổi mật khẩu',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _currPassCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(
                      labelText: 'Mật khẩu hiện tại',
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _newPassCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(
                      labelText: 'Mật khẩu mới (tối thiểu 6 ký tự)',
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _confirmPassCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(
                      labelText: 'Xác nhận mật khẩu mới',
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 14),
                  OutlinedButton.icon(
                    onPressed: _savingPass ? null : _changePassword,
                    icon: const Icon(Icons.lock_reset, size: 18),
                    label: Text(_savingPass ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _statBox(String label, String value) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 6),
      decoration: BoxDecoration(
        color: Colors.white12,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        children: [
          Text(label, style: const TextStyle(color: Color(0xFFBBF7D0), fontSize: 11)),
          const SizedBox(height: 2),
          Text(
            value,
            style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
          ),
        ],
      ),
    );
  }

  String _formatVnd(int value) {
    final neg = value < 0;
    final digits = value.abs().toString();
    final buf = StringBuffer();
    for (int i = 0; i < digits.length; i++) {
      final revIdx = digits.length - i;
      buf.write(digits[i]);
      if (revIdx > 1 && revIdx % 3 == 1) buf.write('.');
    }
    return '${neg ? "-" : ""}$buf ₫';
  }

  Widget _infoRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(color: Colors.black54, fontSize: 13)),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
            ),
          ),
        ],
      ),
    );
  }
}

import 'package:flutter/material.dart';

import '../config/app_config.dart';
import '../services/api_client.dart';
import 'home_shell.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _api = ApiClient();
  final _identifierCtrl = TextEditingController();
  final _passCtrl = TextEditingController();

  // Phone register fields
  final _regNameCtrl = TextEditingController();
  final _regPhoneCtrl = TextEditingController();
  final _regOtpCtrl = TextEditingController();
  final _regPassCtrl = TextEditingController();
  String _regDepartment = 'Văn phòng & XNK';

  bool _isRegisterMode = false;
  bool _loading = false;
  bool _sendingOtp = false;
  String? _error;
  String? _successNotice;
  String? _otpNotice;
  String _currentServer = AppConfig.defaultBaseUrl;

  @override
  void initState() {
    super.initState();
    _loadServerUrl();
  }

  Future<void> _loadServerUrl() async {
    final url = await AppConfig.getBaseUrl();
    if (mounted) setState(() => _currentServer = url);
  }

  @override
  void dispose() {
    _identifierCtrl.dispose();
    _passCtrl.dispose();
    _regNameCtrl.dispose();
    _regPhoneCtrl.dispose();
    _regOtpCtrl.dispose();
    _regPassCtrl.dispose();
    super.dispose();
  }

  Future<void> _openServerSettings() async {
    final ctrl = TextEditingController(text: _currentServer);
    final saved = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Địa chỉ Server API'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Mặc định Android Studio Emulator là http://10.0.2.2:3000.\n'
              'Khi deploy lên Vercel hoặc dùng Tunnel, nhập link https://...',
              style: TextStyle(fontSize: 12, color: Colors.black54),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: ctrl,
              decoration: const InputDecoration(
                labelText: 'API Base URL',
                hintText: 'http://10.0.2.2:3000',
                border: OutlineInputBorder(),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Hủy'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text),
            child: const Text('Lưu'),
          ),
        ],
      ),
    );
    if (saved != null) {
      await AppConfig.setBaseUrl(saved);
      await _loadServerUrl();
    }
  }

  void _fillDemo(String identifier) {
    setState(() {
      _isRegisterMode = false;
      _identifierCtrl.text = identifier;
      _passCtrl.text = '123456';
      _error = null;
    });
  }

  Future<void> _submitLogin() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final user = await _api.login(_identifierCtrl.text, _passCtrl.text);
      if (user.role == 'ADMIN') {
        await _api.clearToken();
        setState(() {
          _error =
              'Tài khoản Admin quản trị trên Web (/admin). Vui lòng dùng tài khoản Nhân viên hoặc Tài xế trên App.';
        });
        return;
      }
      if (!user.canUseApp) {
        await _api.clearToken();
        setState(() {
          _error = 'Tài khoản này thuộc diện Admin chấm hộ, không chấm trên App.';
        });
        return;
      }
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => const HomeShell()),
      );
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _sendOtp() async {
    if (_regPhoneCtrl.text.trim().isEmpty) {
      setState(() => _error = 'Vui lòng nhập số điện thoại');
      return;
    }
    setState(() {
      _sendingOtp = true;
      _error = null;
      _otpNotice = null;
    });
    try {
      final data = await _api.sendPhoneOtp(_regPhoneCtrl.text);
      final devOtp = data['devOtp']?.toString();
      if (mounted) {
        setState(() {
          if (devOtp != null && devOtp.isNotEmpty) {
            _regOtpCtrl.text = devOtp;
            _otpNotice = 'Đã gửi OTP tới ${data['phone']}. Mã test local: $devOtp';
          } else {
            _otpNotice = 'Đã gửi mã OTP 6 số tới ${data['phone']}.';
          }
        });
      }
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _sendingOtp = false);
    }
  }

  Future<void> _submitRegister() async {
    setState(() {
      _loading = true;
      _error = null;
      _successNotice = null;
    });
    try {
      final data = await _api.registerWithPhone(
        fullName: _regNameCtrl.text,
        phone: _regPhoneCtrl.text,
        otpCode: _regOtpCtrl.text,
        password: _regPassCtrl.text,
        department: _regDepartment,
      );
      if (!mounted) return;
      if (data['pendingApproval'] == true) {
        setState(() {
          _isRegisterMode = false;
          _identifierCtrl.text = _regPhoneCtrl.text.trim();
          _passCtrl.clear();
          _successNotice = (data['message']?.toString() ??
              'Đăng ký thành công! Tài khoản đang chờ Quản trị viên duyệt trước khi đăng nhập.');
        });
        return;
      }
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => const HomeShell()),
      );
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    const brandGreen = Color(0xFF166534);
    const brandDark = Color(0xFF14532D);

    return Scaffold(
      backgroundColor: brandDark,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: Card(
              elevation: 8,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(24),
              ),
              clipBehavior: Clip.antiAlias,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: double.infinity,
                    color: brandGreen,
                    padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
                    child: Column(
                      children: [
                        Align(
                          alignment: Alignment.topRight,
                          child: IconButton(
                            onPressed: _openServerSettings,
                            tooltip: 'Cấu hình Server URL',
                            icon: const Icon(Icons.settings, color: Colors.white70),
                          ),
                        ),
                        const Icon(Icons.eco, size: 48, color: Color(0xFFBBF7D0)),
                        const SizedBox(height: 8),
                        const Text(
                          'Đất Lành Nông Thịnh',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 22,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        const SizedBox(height: 4),
                        const Text(
                          'App Chấm Công Nhân Viên & Tài Xế',
                          style: TextStyle(color: Color(0xFFD1FAE5), fontSize: 13),
                        ),
                      ],
                    ),
                  ),

                  // Mode Switcher
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
                    child: SegmentedButton<bool>(
                      segments: const [
                        ButtonSegment(value: false, label: Text('Đăng nhập')),
                        ButtonSegment(value: true, label: Text('Đăng ký SĐT')),
                      ],
                      selected: {_isRegisterMode},
                      onSelectionChanged: (s) {
                        setState(() {
                          _isRegisterMode = s.first;
                          _error = null;
                        });
                      },
                    ),
                  ),

                  Padding(
                    padding: const EdgeInsets.all(22),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_successNotice != null)
                          Container(
                            margin: const EdgeInsets.only(bottom: 14),
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: Colors.green.shade50,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: Colors.green.shade200),
                            ),
                            child: Text(
                              _successNotice!,
                              style: TextStyle(color: Colors.green.shade900, fontSize: 13),
                            ),
                          ),
                        if (_error != null)
                          Container(
                            margin: const EdgeInsets.only(bottom: 14),
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: Colors.red.shade50,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: Colors.red.shade200),
                            ),
                            child: Text(
                              _error!,
                              style: TextStyle(color: Colors.red.shade800, fontSize: 13),
                            ),
                          ),
                        if (!_isRegisterMode) ...[
                          TextField(
                            controller: _identifierCtrl,
                            decoration: const InputDecoration(
                              labelText: 'Email hoặc Số điện thoại',
                              prefixIcon: Icon(Icons.person_outline),
                              border: OutlineInputBorder(),
                            ),
                          ),
                          const SizedBox(height: 14),
                          TextField(
                            controller: _passCtrl,
                            obscureText: true,
                            decoration: const InputDecoration(
                              labelText: 'Mật khẩu',
                              prefixIcon: Icon(Icons.lock_outline),
                              border: OutlineInputBorder(),
                            ),
                          ),
                          const SizedBox(height: 18),
                          FilledButton(
                            onPressed: _loading ? null : _submitLogin,
                            style: FilledButton.styleFrom(
                              backgroundColor: brandGreen,
                              padding: const EdgeInsets.symmetric(vertical: 15),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(14),
                              ),
                            ),
                            child: Text(
                              _loading ? 'Đang đăng nhập...' : 'Đăng nhập',
                              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                            ),
                          ),
                          const SizedBox(height: 16),
                          const Text(
                            'Điền nhanh tài khoản test (MK: 123456)',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 12, color: Colors.black45),
                          ),
                          const SizedBox(height: 8),
                          Row(
                            children: [
                              Expanded(
                                child: OutlinedButton.icon(
                                  onPressed: () => _fillDemo('0902000001'),
                                  icon: const Icon(Icons.phone_android, size: 16),
                                  label: const Text('NV VP (SĐT)'),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: OutlinedButton.icon(
                                  onPressed: () => _fillDemo('tx1@nongthinh.vn'),
                                  icon: const Icon(Icons.local_shipping, size: 16),
                                  label: const Text('Tài xế'),
                                ),
                              ),
                            ],
                          ),
                        ] else ...[
                          TextField(
                            controller: _regNameCtrl,
                            decoration: const InputDecoration(
                              labelText: 'Họ và tên',
                              prefixIcon: Icon(Icons.badge_outlined),
                              border: OutlineInputBorder(),
                              isDense: true,
                            ),
                          ),
                          const SizedBox(height: 12),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: _regPhoneCtrl,
                                  keyboardType: TextInputType.phone,
                                  decoration: const InputDecoration(
                                    labelText: 'Số điện thoại',
                                    prefixIcon: Icon(Icons.phone),
                                    border: OutlineInputBorder(),
                                    isDense: true,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              OutlinedButton(
                                onPressed: _sendingOtp ? null : _sendOtp,
                                child: Text(_sendingOtp ? '...' : 'Gửi OTP'),
                              ),
                            ],
                          ),
                          if (_otpNotice != null) ...[
                            const SizedBox(height: 8),
                            Container(
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: Colors.green.shade50,
                                borderRadius: BorderRadius.circular(10),
                                border: Border.all(color: Colors.green.shade200),
                              ),
                              child: Text(
                                _otpNotice!,
                                style: TextStyle(color: Colors.green.shade900, fontSize: 12),
                              ),
                            ),
                          ],
                          const SizedBox(height: 12),
                          TextField(
                            controller: _regOtpCtrl,
                            keyboardType: TextInputType.number,
                            maxLength: 6,
                            decoration: const InputDecoration(
                              labelText: 'Mã OTP (6 số)',
                              prefixIcon: Icon(Icons.pin_outlined),
                              border: OutlineInputBorder(),
                              isDense: true,
                              counterText: '',
                            ),
                          ),
                          const SizedBox(height: 12),
                          DropdownButtonFormField<String>(
                            value: _regDepartment,
                            decoration: const InputDecoration(
                              labelText: 'Bộ phận',
                              border: OutlineInputBorder(),
                              isDense: true,
                            ),
                            items: const [
                              DropdownMenuItem(
                                value: 'Văn phòng & XNK',
                                child: Text('Văn phòng & XNK'),
                              ),
                              DropdownMenuItem(value: 'Tài xế', child: Text('Tài xế')),
                              DropdownMenuItem(
                                value: 'Xưởng sản xuất',
                                child: Text('Xưởng sản xuất'),
                              ),
                            ],
                            onChanged: (v) {
                              if (v != null) setState(() => _regDepartment = v);
                            },
                          ),
                          const SizedBox(height: 12),
                          TextField(
                            controller: _regPassCtrl,
                            obscureText: true,
                            decoration: const InputDecoration(
                              labelText: 'Mật khẩu (tối thiểu 6 ký tự)',
                              prefixIcon: Icon(Icons.lock_outline),
                              border: OutlineInputBorder(),
                              isDense: true,
                            ),
                          ),
                          const SizedBox(height: 16),
                          FilledButton(
                            onPressed: _loading ? null : _submitRegister,
                            style: FilledButton.styleFrom(
                              backgroundColor: brandGreen,
                              padding: const EdgeInsets.symmetric(vertical: 15),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(14),
                              ),
                            ),
                            child: Text(
                              _loading ? 'Đang đăng ký...' : 'Hoàn tất đăng ký & Vào App',
                              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                            ),
                          ),
                        ],
                        const SizedBox(height: 12),
                        Text(
                          'Server: $_currentServer',
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 11, color: Colors.black38),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

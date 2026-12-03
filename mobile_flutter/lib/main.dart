import 'package:flutter/material.dart';

import 'screens/home_shell.dart';
import 'screens/login_screen.dart';
import 'services/api_client.dart';

void main() {
  runApp(const NongThinhApp());
}

class NongThinhApp extends StatelessWidget {
  const NongThinhApp({super.key});

  @override
  Widget build(BuildContext context) {
    const brandGreen = Color(0xFF166534);
    return MaterialApp(
      title: 'Nông Thịnh Attendance',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: brandGreen,
          primary: brandGreen,
        ),
        useMaterial3: true,
        scaffoldBackgroundColor: const Color(0xFFF8FAFC),
        appBarTheme: const AppBarTheme(
          backgroundColor: brandGreen,
          foregroundColor: Colors.white,
          elevation: 0,
        ),
      ),
      home: const _AuthGate(),
    );
  }
}

class _AuthGate extends StatefulWidget {
  const _AuthGate();

  @override
  State<_AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<_AuthGate> {
  final _api = ApiClient();
  bool _checking = true;
  bool _loggedIn = false;

  @override
  void initState() {
    super.initState();
    _checkSession();
  }

  Future<void> _checkSession() async {
    try {
      final token = await _api.getToken();
      if (token != null && token.isNotEmpty) {
        await _api.getMe();
        if (mounted) {
          setState(() {
            _loggedIn = true;
            _checking = false;
          });
          return;
        }
      }
    } catch (_) {
      await _api.clearToken();
    }
    if (mounted) {
      setState(() {
        _loggedIn = false;
        _checking = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_checking) {
      return const Scaffold(
        body: Center(
          child: CircularProgressIndicator(color: Color(0xFF166534)),
        ),
      );
    }
    return _loggedIn ? const HomeShell() : const LoginScreen();
  }
}

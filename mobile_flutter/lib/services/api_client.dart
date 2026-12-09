import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../config/app_config.dart';
import '../models/attendance_models.dart';

class ApiException implements Exception {
  final String message;
  final int? statusCode;

  ApiException(this.message, {this.statusCode});

  @override
  String toString() => message;
}

class ApiClient {
  static const String _tokenKey = 'nt_bearer_token';
  static const String _deviceIdKey = 'nt_device_id';

  Future<String> getOrCreateDeviceId() async {
    final prefs = await SharedPreferences.getInstance();
    final existing = prefs.getString(_deviceIdKey);
    if (existing != null && existing.length >= 8) {
      return existing;
    }
    final rng = Random.secure();
    final bytes = List<int>.generate(12, (_) => rng.nextInt(256));
    final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
    final id = 'nt-android-$hex';
    await prefs.setString(_deviceIdKey, id);
    return id;
  }

  Future<String?> getToken() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_tokenKey);
  }

  Future<void> saveToken(String token) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_tokenKey, token);
  }

  Future<void> clearToken() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_tokenKey);
  }

  Future<Map<String, String>> _authHeaders({bool jsonContent = true}) async {
    final token = await getToken();
    final headers = <String, String>{};
    if (jsonContent) {
      headers['Content-Type'] = 'application/json';
    }
    if (token != null && token.isNotEmpty) {
      headers['Authorization'] = 'Bearer $token';
    }
    return headers;
  }

  Map<String, dynamic> _decodeObject(http.Response res) {
    final decoded = jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode >= 400) {
      final msg = (decoded is Map && decoded['error'] != null)
          ? decoded['error'].toString()
          : 'Lỗi máy chủ (${res.statusCode})';
      throw ApiException(msg, statusCode: res.statusCode);
    }
    return decoded as Map<String, dynamic>;
  }

  List<dynamic> _decodeList(http.Response res) {
    final decoded = jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode >= 400) {
      final msg = (decoded is Map && decoded['error'] != null)
          ? decoded['error'].toString()
          : 'Lỗi máy chủ (${res.statusCode})';
      throw ApiException(msg, statusCode: res.statusCode);
    }
    return decoded as List<dynamic>;
  }

  Future<UserModel> login(String identifier, String password) async {
    final baseUrl = await AppConfig.getBaseUrl();
    final deviceId = await getOrCreateDeviceId();
    final res = await http.post(
      Uri.parse('$baseUrl/api/auth/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'identifier': identifier.trim(),
        'password': password,
        'deviceId': deviceId,
        'deviceName': 'Android · App Nông Thịnh',
      }),
    );
    final data = _decodeObject(res);
    final token = data['accessToken'] as String?;
    if (token == null || token.isEmpty) {
      throw ApiException('Máy chủ không trả về accessToken');
    }
    await saveToken(token);
    return UserModel.fromJson(data['user'] as Map<String, dynamic>);
  }

  Future<Map<String, dynamic>> sendPhoneOtp(String phone) async {
    final baseUrl = await AppConfig.getBaseUrl();
    final res = await http.post(
      Uri.parse('$baseUrl/api/auth/otp/send'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'phone': phone.trim()}),
    );
    return _decodeObject(res);
  }

  Future<Map<String, dynamic>> registerWithPhone({
    required String fullName,
    required String phone,
    required String otpCode,
    required String password,
    String department = 'Văn phòng & XNK',
  }) async {
    final baseUrl = await AppConfig.getBaseUrl();
    final res = await http.post(
      Uri.parse('$baseUrl/api/auth/register-phone'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'fullName': fullName.trim(),
        'phone': phone.trim(),
        'otpCode': otpCode.trim(),
        'password': password,
        'department': department,
      }),
    );
    final data = _decodeObject(res);
    final token = data['accessToken'] as String?;
    if (token != null && token.isNotEmpty) {
      await saveToken(token);
    }
    return data;
  }

  Future<UserModel> getMe() async {
    final baseUrl = await AppConfig.getBaseUrl();
    final res = await http.get(
      Uri.parse('$baseUrl/api/auth/me'),
      headers: await _authHeaders(),
    );
    return UserModel.fromJson(_decodeObject(res));
  }

  Future<List<BranchModel>> getBranches() async {
    final baseUrl = await AppConfig.getBaseUrl();
    final res = await http.get(
      Uri.parse('$baseUrl/api/branches'),
      headers: await _authHeaders(),
    );
    return _decodeList(res)
        .map((e) => BranchModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<List<AttendanceRecordModel>> getMyAttendance(String month) async {
    final baseUrl = await AppConfig.getBaseUrl();
    final res = await http.get(
      Uri.parse('$baseUrl/api/attendance/me?month=$month'),
      headers: await _authHeaders(),
    );
    return _decodeList(res)
        .map((e) => AttendanceRecordModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<AttendanceRecordModel> checkIn({
    required int actualBranchId,
    required double gpsLat,
    required double gpsLng,
    bool isMockLocation = false,
    String? note,
    File? photoFile,
  }) async {
    final baseUrl = await AppConfig.getBaseUrl();
    final token = await getToken();

    final request = http.MultipartRequest(
      'POST',
      Uri.parse('$baseUrl/api/attendance/check-in'),
    );
    if (token != null && token.isNotEmpty) {
      request.headers['Authorization'] = 'Bearer $token';
    }
    request.fields['actualBranchId'] = actualBranchId.toString();
    request.fields['gpsLat'] = gpsLat.toString();
    request.fields['gpsLng'] = gpsLng.toString();
    request.fields['isMockLocation'] = isMockLocation.toString();
    if (note != null && note.trim().isNotEmpty) {
      request.fields['note'] = note.trim();
    }
    if (photoFile != null) {
      request.files.add(
        await http.MultipartFile.fromPath('photo', photoFile.path),
      );
    }

    final streamed = await request.send();
    final res = await http.Response.fromStream(streamed);
    return AttendanceRecordModel.fromJson(_decodeObject(res));
  }

  Future<AttendanceRecordModel> checkOut({
    required double gpsLat,
    required double gpsLng,
    bool isMockLocation = false,
    String? note,
    File? photoFile,
  }) async {
    final baseUrl = await AppConfig.getBaseUrl();
    final token = await getToken();

    final request = http.MultipartRequest(
      'POST',
      Uri.parse('$baseUrl/api/attendance/check-out'),
    );
    if (token != null && token.isNotEmpty) {
      request.headers['Authorization'] = 'Bearer $token';
    }
    request.fields['gpsLat'] = gpsLat.toString();
    request.fields['gpsLng'] = gpsLng.toString();
    request.fields['isMockLocation'] = isMockLocation.toString();
    if (note != null && note.trim().isNotEmpty) {
      request.fields['note'] = note.trim();
    }
    if (photoFile != null) {
      request.files.add(
        await http.MultipartFile.fromPath('photo', photoFile.path),
      );
    }

    final streamed = await request.send();
    final res = await http.Response.fromStream(streamed);
    return AttendanceRecordModel.fromJson(_decodeObject(res));
  }

  Future<ProfileResponseModel> getProfile() async {
    final baseUrl = await AppConfig.getBaseUrl();
    final res = await http.get(
      Uri.parse('$baseUrl/api/profile'),
      headers: await _authHeaders(),
    );
    return ProfileResponseModel.fromJson(_decodeObject(res));
  }

  Future<UserModel> updateProfile({
    required String fullName,
    String? phone,
    String? address,
    String? dateOfBirth,
  }) async {
    final baseUrl = await AppConfig.getBaseUrl();
    final res = await http.put(
      Uri.parse('$baseUrl/api/profile'),
      headers: await _authHeaders(),
      body: jsonEncode({
        'fullName': fullName.trim(),
        'phone': (phone != null && phone.trim().isNotEmpty) ? phone.trim() : null,
        'address': (address != null && address.trim().isNotEmpty) ? address.trim() : null,
        'dateOfBirth':
            (dateOfBirth != null && dateOfBirth.trim().isNotEmpty) ? dateOfBirth.trim() : null,
      }),
    );
    return UserModel.fromJson(_decodeObject(res));
  }

  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    final baseUrl = await AppConfig.getBaseUrl();
    final res = await http.post(
      Uri.parse('$baseUrl/api/profile/password'),
      headers: await _authHeaders(),
      body: jsonEncode({
        'currentPassword': currentPassword,
        'newPassword': newPassword,
      }),
    );
    _decodeObject(res);
  }

  Future<UserModel> uploadAvatar(File file) async {
    final baseUrl = await AppConfig.getBaseUrl();
    final token = await getToken();
    final request = http.MultipartRequest(
      'POST',
      Uri.parse('$baseUrl/api/profile/avatar'),
    );
    if (token != null && token.isNotEmpty) {
      request.headers['Authorization'] = 'Bearer $token';
    }
    request.files.add(await http.MultipartFile.fromPath('avatar', file.path));
    final streamed = await request.send();
    final res = await http.Response.fromStream(streamed);
    return UserModel.fromJson(_decodeObject(res));
  }
}

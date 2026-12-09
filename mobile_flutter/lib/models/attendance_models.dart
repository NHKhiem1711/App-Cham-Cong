import 'dart:math' as math;

class BranchModel {
  final int id;
  final String code;
  final String name;
  final String? address;
  final double latitude;
  final double longitude;
  final int radiusMeters;
  final String? wifiSsid;

  BranchModel({
    required this.id,
    required this.code,
    required this.name,
    this.address,
    required this.latitude,
    required this.longitude,
    required this.radiusMeters,
    this.wifiSsid,
  });

  factory BranchModel.fromJson(Map<String, dynamic> json) {
    return BranchModel(
      id: (json['id'] as num).toInt(),
      code: json['code'] as String,
      name: json['name'] as String,
      address: json['address'] as String?,
      latitude: (json['latitude'] as num).toDouble(),
      longitude: (json['longitude'] as num).toDouble(),
      radiusMeters: (json['radiusMeters'] as num).toInt(),
      wifiSsid: json['wifiSsid'] as String?,
    );
  }
}

class WorkShiftModel {
  final int id;
  final String name;
  final String startTime;
  final String endTime;

  WorkShiftModel({
    required this.id,
    required this.name,
    required this.startTime,
    required this.endTime,
  });

  factory WorkShiftModel.fromJson(Map<String, dynamic> json) {
    return WorkShiftModel(
      id: (json['id'] as num).toInt(),
      name: json['name'] as String,
      startTime: json['startTime'] as String,
      endTime: json['endTime'] as String,
    );
  }
}

class UserModel {
  final int id;
  final String empCode;
  final String fullName;
  final String? email;
  final String role;
  final String department;
  final String? position;
  final String? phone;
  final String? address;
  final String? dateOfBirth;
  final String? joinDate;
  final String? avatarUrl;
  final int defaultBranchId;
  final String? defaultBranchName;
  final int dailyWage;
  final bool canUseApp;
  final WorkShiftModel? defaultShift;

  UserModel({
    required this.id,
    required this.empCode,
    required this.fullName,
    this.email,
    required this.role,
    required this.department,
    this.position,
    this.phone,
    this.address,
    this.dateOfBirth,
    this.joinDate,
    this.avatarUrl,
    required this.defaultBranchId,
    this.defaultBranchName,
    required this.dailyWage,
    required this.canUseApp,
    this.defaultShift,
  });

  bool get isDriver => department == 'Tài xế';

  factory UserModel.fromJson(Map<String, dynamic> json) {
    final branch = json['defaultBranch'] as Map<String, dynamic>?;
    return UserModel(
      id: (json['id'] as num).toInt(),
      empCode: json['empCode'] as String,
      fullName: json['fullName'] as String,
      email: json['email'] as String?,
      role: json['role'] as String,
      department: json['department'] as String,
      position: json['position'] as String?,
      phone: json['phone'] as String?,
      address: json['address'] as String?,
      dateOfBirth: json['dateOfBirth'] as String?,
      joinDate: json['joinDate'] as String?,
      avatarUrl: json['avatarUrl'] as String?,
      defaultBranchId: (json['defaultBranchId'] as num).toInt(),
      defaultBranchName: branch?['name'] as String?,
      dailyWage: (json['dailyWage'] as num?)?.toInt() ?? 380000,
      canUseApp: json['canUseApp'] as bool? ?? true,
      defaultShift: json['defaultShift'] != null
          ? WorkShiftModel.fromJson(json['defaultShift'] as Map<String, dynamic>)
          : null,
    );
  }
}

class MonthlySummaryModel {
  final String month;
  final double workDays;
  final double holidayWorkDays;
  final int lateDays;
  final double totalOtHours;
  final double payableDays;
  final int basePay;
  final int holidayPay;
  final int otPay;
  final int mondayBonus;
  final int totalAllowances;
  final int mondayAbsencePenalty;
  final int excessAbsencePenalty;
  final int insuranceDeduction;
  final int salaryAdvance;
  final int debtDeduction;
  final int totalDeductions;
  final int netSalary;
  final int estimatedSalary;

  MonthlySummaryModel({
    required this.month,
    required this.workDays,
    this.holidayWorkDays = 0,
    required this.lateDays,
    required this.totalOtHours,
    required this.payableDays,
    this.basePay = 0,
    this.holidayPay = 0,
    this.otPay = 0,
    this.mondayBonus = 0,
    this.totalAllowances = 0,
    this.mondayAbsencePenalty = 0,
    this.excessAbsencePenalty = 0,
    this.insuranceDeduction = 0,
    this.salaryAdvance = 0,
    this.debtDeduction = 0,
    this.totalDeductions = 0,
    this.netSalary = 0,
    required this.estimatedSalary,
  });

  factory MonthlySummaryModel.fromJson(Map<String, dynamic> json) {
    final est = (json['estimatedSalary'] as num).toInt();
    return MonthlySummaryModel(
      month: json['month'] as String,
      workDays: (json['workDays'] as num).toDouble(),
      holidayWorkDays: (json['holidayWorkDays'] as num?)?.toDouble() ?? 0,
      lateDays: (json['lateDays'] as num).toInt(),
      totalOtHours: (json['totalOtHours'] as num).toDouble(),
      payableDays: (json['payableDays'] as num).toDouble(),
      basePay: (json['basePay'] as num?)?.toInt() ?? 0,
      holidayPay: (json['holidayPay'] as num?)?.toInt() ?? 0,
      otPay: (json['otPay'] as num?)?.toInt() ?? 0,
      mondayBonus: (json['mondayBonus'] as num?)?.toInt() ?? 0,
      totalAllowances: (json['totalAllowances'] as num?)?.toInt() ?? 0,
      mondayAbsencePenalty: (json['mondayAbsencePenalty'] as num?)?.toInt() ?? 0,
      excessAbsencePenalty: (json['excessAbsencePenalty'] as num?)?.toInt() ?? 0,
      insuranceDeduction: (json['insuranceDeduction'] as num?)?.toInt() ?? 0,
      salaryAdvance: (json['salaryAdvance'] as num?)?.toInt() ?? 0,
      debtDeduction: (json['debtDeduction'] as num?)?.toInt() ?? 0,
      totalDeductions: (json['totalDeductions'] as num?)?.toInt() ?? 0,
      netSalary: (json['netSalary'] as num?)?.toInt() ?? est,
      estimatedSalary: est,
    );
  }
}

class ProfileResponseModel {
  final UserModel user;
  final MonthlySummaryModel monthlySummary;

  ProfileResponseModel({
    required this.user,
    required this.monthlySummary,
  });

  factory ProfileResponseModel.fromJson(Map<String, dynamic> json) {
    return ProfileResponseModel(
      user: UserModel.fromJson(json['user'] as Map<String, dynamic>),
      monthlySummary: MonthlySummaryModel.fromJson(
        json['monthlySummary'] as Map<String, dynamic>,
      ),
    );
  }
}

class AttendanceRecordModel {
  final int id;
  final String workDate;
  final int actualBranchId;
  final String? actualBranchName;
  final String? checkInTime;
  final String? checkOutTime;
  final String statusCode;
  final double otHours;
  final String source;
  final String? photoUrl;
  final String? note;

  AttendanceRecordModel({
    required this.id,
    required this.workDate,
    required this.actualBranchId,
    this.actualBranchName,
    this.checkInTime,
    this.checkOutTime,
    required this.statusCode,
    required this.otHours,
    required this.source,
    this.photoUrl,
    this.note,
  });

  factory AttendanceRecordModel.fromJson(Map<String, dynamic> json) {
    final branch = json['actualBranch'] as Map<String, dynamic>?;
    return AttendanceRecordModel(
      id: (json['id'] as num).toInt(),
      workDate: json['workDate'] as String,
      actualBranchId: (json['actualBranchId'] as num).toInt(),
      actualBranchName: branch?['name'] as String?,
      checkInTime: json['checkInTime'] as String?,
      checkOutTime: json['checkOutTime'] as String?,
      statusCode: json['statusCode'] as String,
      otHours: (json['otHours'] as num?)?.toDouble() ?? 0,
      source: json['source'] as String,
      photoUrl: json['photoUrl'] as String?,
      note: json['note'] as String?,
    );
  }
}

int calculateHaversineMeters(
  double lat1,
  double lng1,
  double lat2,
  double lng2,
) {
  const double earthRadius = 6371000;
  double toRad(double deg) => deg * math.pi / 180.0;
  final dLat = toRad(lat2 - lat1);
  final dLng = toRad(lng2 - lng1);
  final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
      math.cos(toRad(lat1)) *
          math.cos(toRad(lat2)) *
          math.sin(dLng / 2) *
          math.sin(dLng / 2);
  final c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
  return (earthRadius * c).round();
}

// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Arabic (`ar`).
class AppLocalizationsAr extends AppLocalizations {
  AppLocalizationsAr([String locale = 'ar']) : super(locale);

  @override
  String get loginTitle => 'أهلًا بيك';

  @override
  String get loginPhoneHint => 'رقم الموبايل';

  @override
  String get loginEmailHint => 'الإيميل';

  @override
  String get loginPhoneError => 'اكتب رقم موبايل مصري من 11 رقم';

  @override
  String get loginEmailError => 'اكتب إيميل صحيح';

  @override
  String sendCodeBy(String method) {
    return 'ابعت الكود على $method';
  }

  @override
  String get methodWhatsapp => 'واتساب';

  @override
  String get methodSms => 'رسالة SMS';

  @override
  String get methodEmail => 'الإيميل';

  @override
  String get codeTitle => 'اكتب الكود';

  @override
  String codeSentBy(String method) {
    return 'بعتنا كود من 4 أرقام على $method';
  }

  @override
  String get codeError => 'الكود مش صحيح. راجعه وجرب تاني';

  @override
  String codeFallback(String method) {
    return 'الكود ما وصلش؟ ابعته على $method';
  }

  @override
  String codeDemo(String code) {
    return 'نسخة تجريبية، اكتب $code';
  }

  @override
  String get confirm => 'تأكيد';

  @override
  String get back => 'رجوع';

  @override
  String get next => 'التالي';

  @override
  String get save => 'حفظ';

  @override
  String get keep => 'لا، سيبه';

  @override
  String get navHome => 'الرئيسية';

  @override
  String get navBookings => 'حجوزاتي';

  @override
  String get navRecords => 'السجل';

  @override
  String get navAccount => 'حسابي';

  @override
  String get bookNow => 'احجز صيانة';

  @override
  String serviceDueIn(String km) {
    return 'الصيانة الجاية بعد $km كم';
  }

  @override
  String serviceOverdue(String km) {
    return 'الصيانة متأخرة $km كم';
  }

  @override
  String odometer(String km) {
    return '$km كم';
  }

  @override
  String get nextBooking => 'الحجز الجاي';

  @override
  String get noBooking => 'مفيش حجز قادم';

  @override
  String get ourServices => 'الخدمات';

  @override
  String get myCars => 'عربياتي';

  @override
  String get branches => 'الفروع';

  @override
  String get addCar => 'إضافة عربية';

  @override
  String get carModel => 'الموديل';

  @override
  String get carYear => 'سنة الصنع';

  @override
  String get carPlate => 'رقم اللوحة';

  @override
  String get carOdometer => 'عداد الكيلومترات';

  @override
  String get fieldRequired => 'الخانة دي مطلوبة';

  @override
  String get yearError => 'اكتب سنة صحيحة';

  @override
  String get numberError => 'اكتب رقم صحيح';

  @override
  String get stepCar => 'اختار العربية';

  @override
  String get stepServices => 'اختار الخدمة';

  @override
  String get stepBranch => 'اختار الفرع';

  @override
  String get stepTime => 'اختار الميعاد';

  @override
  String get stepReview => 'راجع الحجز';

  @override
  String stepOf(String current, String total) {
    return 'خطوة $current من $total';
  }

  @override
  String get branchClosed => 'الفرع قافل اليوم ده. اختار يوم تاني';

  @override
  String get slotFull => 'كامل';

  @override
  String get slotTaken => 'الميعاد ده اتحجز حالًا. اختار ميعاد تاني';

  @override
  String get estimatedTotal => 'الإجمالي المتوقع';

  @override
  String get total => 'الإجمالي';

  @override
  String get priceNote => 'أي شغل إضافي مش هيتنفذ غير بموافقتك.';

  @override
  String get confirmBooking => 'أكد الحجز';

  @override
  String get bookingDone => 'حجزك اتأكد';

  @override
  String bookingNumber(String id) {
    return 'حجز رقم $id';
  }

  @override
  String price(String amount) {
    return '$amount ج.م';
  }

  @override
  String minutes(String count) {
    return '$count دقيقة';
  }

  @override
  String get statusConfirmed => 'حجز مؤكد';

  @override
  String get statusReceived => 'العربية وصلت';

  @override
  String get statusInProgress => 'تحت الصيانة';

  @override
  String get statusAwaitingApproval => 'في انتظار موافقتك';

  @override
  String get statusReady => 'جاهزة للاستلام';

  @override
  String get statusDelivered => 'تم التسليم';

  @override
  String get statusCancelled => 'ملغي';

  @override
  String get extraWorkTitle => 'الفني لقى شغل إضافي';

  @override
  String get approve => 'موافق';

  @override
  String get reject => 'مش موافق';

  @override
  String get extraApproved => 'وافقت على البند ده';

  @override
  String get extraRejected => 'رفضت البند ده';

  @override
  String get reschedule => 'تغيير الميعاد';

  @override
  String get cancelBooking => 'إلغاء الحجز';

  @override
  String get cancelQuestion => 'تلغي الحجز؟';

  @override
  String get cancelBody => 'الميعاد هيبقى متاح لعميل تاني.';

  @override
  String get bookingsEmpty => 'لسه مفيش حجوزات مفتوحة';

  @override
  String get recordsEmpty => 'سجل الصيانة هيظهر هنا بعد أول زيارة';

  @override
  String hours(String open, String close) {
    return 'من $open لـ $close، والجمعة إجازة';
  }

  @override
  String get language => 'اللغة';

  @override
  String get languageOther => 'English';

  @override
  String get logout => 'تسجيل الخروج';

  @override
  String get deleteAccount => 'حذف الحساب';

  @override
  String get deleteQuestion => 'تحذف حسابك؟';

  @override
  String get deleteBody => 'بيانات عربياتك وحجوزاتك هتتمسح ومش هترجع.';

  @override
  String get loadError => 'حصلت مشكلة في التحميل';

  @override
  String get retry => 'جرب تاني';

  @override
  String get actionError => 'العملية ما تمتش. جرب تاني';
}

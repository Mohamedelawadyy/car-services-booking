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
  String codeSentBy(String count, String method) {
    return 'بعتنا كود من $count أرقام على $method';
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

  @override
  String get registerTitle => 'أول مرة معانا؟';

  @override
  String get registerBody => 'كمل بياناتك مرة واحدة بس.';

  @override
  String get yourName => 'الاسم';

  @override
  String get nameError => 'اكتب اسمك';

  @override
  String get createAccount => 'إنشاء الحساب';

  @override
  String get otherContactTitle => 'عندنا حساب بالبيانات دي';

  @override
  String otherContactBody(String method) {
    return 'أكد كمان على $method المسجل عندنا عشان نفتحلك حسابك.';
  }

  @override
  String get methodUnavailable => 'الدخول مش متاح دلوقتي. كلم المركز';

  @override
  String get chassisNumber => 'رقم الشاسيه';

  @override
  String get chassisHelp => '17 حرف ورقم، والعربيات القديمة أقل';

  @override
  String get chassisError => 'راجع رقم الشاسيه في الرخصة';

  @override
  String get engineNumber => 'رقم الموتور';

  @override
  String get engineError => 'اكتب رقم الموتور زي ما هو في الرخصة';

  @override
  String get carVerified => 'المركز طابق الأرقام';

  @override
  String get carNotVerified => 'المركز هيطابق الأرقام في أول زيارة';

  @override
  String get removeCar => 'شيل العربية من حسابي';

  @override
  String get removeCarQuestion => 'تشيل العربية؟';

  @override
  String get removeCarBody => 'تاريخ الصيانة هيفضل محفوظ عند المركز.';

  @override
  String dueAtKm(String service, String km) {
    return '$service عند $km كم';
  }

  @override
  String dueOn(String service, String day) {
    return '$service يوم $day';
  }

  @override
  String get nextServices => 'الصيانات الجاية';

  @override
  String get dueSoon => 'قربت';

  @override
  String get history => 'تاريخ الصيانة';

  @override
  String get historyEmpty => 'لسه مفيش زيارات للعربية دي';

  @override
  String get warranties => 'الضمان';

  @override
  String warrantyValid(String day) {
    return 'ساري لحد $day';
  }

  @override
  String warrantyEnded(String day) {
    return 'انتهى $day';
  }

  @override
  String engineIs(String number) {
    return 'موتور $number';
  }

  @override
  String get invoices => 'الفواتير';

  @override
  String get invoicesEmpty => 'لسه مفيش فواتير';

  @override
  String invoiceNumber(String number) {
    return 'فاتورة $number';
  }

  @override
  String get showInvoice => 'شوف الفاتورة';

  @override
  String get paid => 'مدفوعة';

  @override
  String leftToPay(String amount) {
    return 'باقي $amount';
  }

  @override
  String get discount => 'خصم';

  @override
  String vatIncluded(String rate) {
    return 'منها ضريبة $rate%';
  }

  @override
  String get credited => 'إشعار خصم';

  @override
  String taxNumber(String number) {
    return 'رقم التسجيل الضريبي $number';
  }

  @override
  String quantity(String name, String count) {
    return '$name × $count';
  }

  @override
  String get complaints => 'الشكاوى';

  @override
  String get complaintsEmpty => 'لو في أي مشكلة ابعتلنا هنا وهنرد عليك';

  @override
  String get newComplaint => 'شكوى جديدة';

  @override
  String get complaintSubject => 'الموضوع';

  @override
  String get complaintBody => 'احكيلنا حصل إيه';

  @override
  String get complaintVisit => 'الزيارة';

  @override
  String get complaintNoVisit => 'مش على زيارة معينة';

  @override
  String get tooShort => 'اكتب تفاصيل أكتر';

  @override
  String get send => 'إرسال';

  @override
  String get writeReply => 'اكتب رسالة';

  @override
  String get addPhoto => 'إضافة صورة';

  @override
  String get ticketNew => 'جديدة';

  @override
  String get ticketInProgress => 'شغالين عليها';

  @override
  String get ticketWaiting => 'مستنيين ردك';

  @override
  String get ticketResolved => 'اتحلت';

  @override
  String get theCenter => 'المركز';

  @override
  String get photos => 'الصور';

  @override
  String get rateTitle => 'الزيارة كانت عاملة إزاي؟';

  @override
  String get rateComment => 'عايز تقول حاجة؟';

  @override
  String get rateSend => 'ابعت التقييم';

  @override
  String get rateDone => 'شكرًا على تقييمك';

  @override
  String rateStars(String count) {
    return '$count من 5';
  }

  @override
  String get notices => 'التنبيهات';

  @override
  String get noticesEmpty => 'مفيش تنبيهات';

  @override
  String noticeApproval(String number) {
    return 'محتاجين موافقتك على شغل إضافي في حجز $number';
  }

  @override
  String noticeReady(String number) {
    return 'عربيتك جاهزة للاستلام، حجز $number';
  }

  @override
  String noticeDelivered(String number) {
    return 'استلمت عربيتك. قيم زيارتك، حجز $number';
  }

  @override
  String noticeMoved(String number, String time) {
    return 'المركز غير ميعاد حجز $number لـ $time';
  }

  @override
  String noticeCancelled(String number) {
    return 'المركز لغى حجز $number';
  }

  @override
  String noticeTomorrow(String time) {
    return 'بكرة ميعاد صيانتك $time';
  }

  @override
  String noticeInvoice(String number) {
    return 'فاتورة $number نزلت';
  }

  @override
  String noticeReply(String number) {
    return 'رد جديد على شكوى رقم $number';
  }

  @override
  String noticeDue(String plate, String service) {
    return '$plate قربت على $service';
  }

  @override
  String get statusNoShow => 'ما حضرتش';

  @override
  String get closed => 'إجازة';

  @override
  String hoursRange(String open, String close) {
    return '$open لـ $close';
  }

  @override
  String get errorOffline => 'مفيش اتصال بالسيرفر. راجع النت';

  @override
  String get errorPriceChanged => 'السعر اتغير. راجعه وأكد تاني';

  @override
  String get errorCarBooked => 'العربية دي ليها حجز في نفس الوقت';

  @override
  String get errorTooManyBookings => 'عندك 5 حجوزات مفتوحة. ده الحد الأقصى';

  @override
  String get errorBookingClosed => 'الحجز ده ما ينفعش يتغير دلوقتي. كلم الفرع';

  @override
  String get errorCarRegistered =>
      'العربية دي مسجلة عند المركز باسم حد تاني. كلم المركز';

  @override
  String get errorCarAdded => 'العربية دي عندك في الحساب';

  @override
  String get errorEngineUsed =>
      'رقم الموتور ده مسجل على عربية تانية. راجعه أو كلم المركز';

  @override
  String get errorCarYear => 'سنة الصنع مش مناسبة للموديل ده';

  @override
  String get errorCarBusy => 'العربية ليها حجز مفتوح';

  @override
  String get errorCarInService => 'استلم عربيتك الأول';

  @override
  String get errorWait => 'استنى شوية قبل ما تطلب كود تاني';

  @override
  String get errorContactUsed => 'البيانات دي مستخدمة في حساب تاني';

  @override
  String get errorAnswered => 'البند ده اترد عليه خلاص';

  @override
  String get errorPhoto => 'ابعت صورة JPG أو PNG أصغر من 10 ميجا';

  @override
  String get serviceDueNow => 'الصيانة مستحقة دلوقتي';

  @override
  String get offersTitle => 'عروض ليك';

  @override
  String offerPercent(String percent) {
    return 'خصم $percent%';
  }

  @override
  String offerUntil(String day) {
    return 'احجز لحد $day';
  }

  @override
  String recallTitle(String title) {
    return 'الشركة طلبت عربيتك لإصلاح: $title';
  }

  @override
  String get recallFree => 'الإصلاح مجاني';

  @override
  String get recallCall => 'كلم الفرع عشان تحدد ميعاد';

  @override
  String get recallBook => 'احجز الإصلاح';

  @override
  String get marketingTitle => 'ابعتولي العروض والخصومات';

  @override
  String get marketingBody => 'تقدر توقفها في أي وقت';

  @override
  String get inspectionTitle => 'حالة العربية وقت الاستلام';

  @override
  String get inspectionAsk =>
      'راجعها وأكدها. لو في حاجة غلط أو ناقصة، قول للاستقبال';

  @override
  String get fuelLevel => 'البنزين';

  @override
  String fuelOf(String count) {
    return '$count من 8';
  }

  @override
  String get damagesNone => 'مفيش خبطات ولا خدوش';

  @override
  String belongings(String list) {
    return 'حاجات سبتها جوه: $list';
  }

  @override
  String get inspectionConfirm => 'تمام، دي حالة عربيتي';

  @override
  String inspectionConfirmed(String day) {
    return 'اتأكدت يوم $day';
  }

  @override
  String get damageFront => 'قدام';

  @override
  String get damageBack => 'ورا';

  @override
  String get damageRight => 'الجنب اليمين';

  @override
  String get damageLeft => 'الجنب الشمال';

  @override
  String get damageRoof => 'السقف';

  @override
  String get damageGlass => 'الإزاز';

  @override
  String get damageWheels => 'الجنوط والكاوتش';

  @override
  String get damageInterior => 'من جوه';

  @override
  String get documents => 'الرخصة والتأمين';

  @override
  String get documentsNote => 'هنفكرك قبلها بشهر وقبلها بأسبوع';

  @override
  String get licenceEnds => 'الرخصة بتخلص';

  @override
  String get insuranceEnds => 'التأمين بيخلص';

  @override
  String get addDate => 'ضيف التاريخ';

  @override
  String get clearDate => 'امسح التاريخ';

  @override
  String get invoicePdf => 'الفاتورة PDF';

  @override
  String noticeCheckIn(String number) {
    return 'راجع حالة عربيتك وقت الاستلام وأكدها، حجز رقم $number';
  }

  @override
  String noticeDeclined(String plate, String items) {
    return '$plate لسه محتاجة: $items';
  }

  @override
  String noticeRecall(String plate, String title) {
    return 'الشركة طلبت عربيتك $plate لإصلاح مجاني: $title';
  }

  @override
  String noticeLicence(String plate, String day) {
    return 'رخصة $plate بتخلص $day';
  }

  @override
  String noticeInsurance(String plate, String day) {
    return 'تأمين $plate بيخلص $day';
  }

  @override
  String get errorOfferGone => 'العرض ده خلص أو اتستخدم. راجع السعر وأكد تاني';

  @override
  String get errorInspectionChanged => 'المركز عدل البيانات. راجعها تاني';
}

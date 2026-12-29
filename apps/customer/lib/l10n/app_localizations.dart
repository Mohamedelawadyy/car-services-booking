import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:material_ui/material_ui.dart' show GlobalMaterialLocalizations;
import 'package:intl/intl.dart' as intl;

import 'app_localizations_ar.dart';
import 'app_localizations_en.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegates.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        ...GlobalMaterialLocalizations.delegates,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('ar'),
    Locale('en'),
  ];

  /// No description provided for @loginTitle.
  ///
  /// In ar, this message translates to:
  /// **'أهلًا بيك'**
  String get loginTitle;

  /// No description provided for @loginPhoneHint.
  ///
  /// In ar, this message translates to:
  /// **'رقم الموبايل'**
  String get loginPhoneHint;

  /// No description provided for @loginEmailHint.
  ///
  /// In ar, this message translates to:
  /// **'الإيميل'**
  String get loginEmailHint;

  /// No description provided for @loginPhoneError.
  ///
  /// In ar, this message translates to:
  /// **'اكتب رقم موبايل مصري من 11 رقم'**
  String get loginPhoneError;

  /// No description provided for @loginEmailError.
  ///
  /// In ar, this message translates to:
  /// **'اكتب إيميل صحيح'**
  String get loginEmailError;

  /// No description provided for @sendCodeBy.
  ///
  /// In ar, this message translates to:
  /// **'ابعت الكود على {method}'**
  String sendCodeBy(String method);

  /// No description provided for @methodWhatsapp.
  ///
  /// In ar, this message translates to:
  /// **'واتساب'**
  String get methodWhatsapp;

  /// No description provided for @methodSms.
  ///
  /// In ar, this message translates to:
  /// **'رسالة SMS'**
  String get methodSms;

  /// No description provided for @methodEmail.
  ///
  /// In ar, this message translates to:
  /// **'الإيميل'**
  String get methodEmail;

  /// No description provided for @codeTitle.
  ///
  /// In ar, this message translates to:
  /// **'اكتب الكود'**
  String get codeTitle;

  /// No description provided for @codeSentBy.
  ///
  /// In ar, this message translates to:
  /// **'بعتنا كود من {count} أرقام على {method}'**
  String codeSentBy(String count, String method);

  /// No description provided for @codeError.
  ///
  /// In ar, this message translates to:
  /// **'الكود مش صحيح. راجعه وجرب تاني'**
  String get codeError;

  /// No description provided for @codeFallback.
  ///
  /// In ar, this message translates to:
  /// **'الكود ما وصلش؟ ابعته على {method}'**
  String codeFallback(String method);

  /// No description provided for @codeDemo.
  ///
  /// In ar, this message translates to:
  /// **'نسخة تجريبية، اكتب {code}'**
  String codeDemo(String code);

  /// No description provided for @confirm.
  ///
  /// In ar, this message translates to:
  /// **'تأكيد'**
  String get confirm;

  /// No description provided for @back.
  ///
  /// In ar, this message translates to:
  /// **'رجوع'**
  String get back;

  /// No description provided for @next.
  ///
  /// In ar, this message translates to:
  /// **'التالي'**
  String get next;

  /// No description provided for @save.
  ///
  /// In ar, this message translates to:
  /// **'حفظ'**
  String get save;

  /// No description provided for @keep.
  ///
  /// In ar, this message translates to:
  /// **'لا، سيبه'**
  String get keep;

  /// No description provided for @navHome.
  ///
  /// In ar, this message translates to:
  /// **'الرئيسية'**
  String get navHome;

  /// No description provided for @navBookings.
  ///
  /// In ar, this message translates to:
  /// **'حجوزاتي'**
  String get navBookings;

  /// No description provided for @navRecords.
  ///
  /// In ar, this message translates to:
  /// **'السجل'**
  String get navRecords;

  /// No description provided for @navAccount.
  ///
  /// In ar, this message translates to:
  /// **'حسابي'**
  String get navAccount;

  /// No description provided for @bookNow.
  ///
  /// In ar, this message translates to:
  /// **'احجز صيانة'**
  String get bookNow;

  /// No description provided for @serviceDueIn.
  ///
  /// In ar, this message translates to:
  /// **'الصيانة الجاية بعد {km} كم'**
  String serviceDueIn(String km);

  /// No description provided for @serviceOverdue.
  ///
  /// In ar, this message translates to:
  /// **'الصيانة متأخرة {km} كم'**
  String serviceOverdue(String km);

  /// No description provided for @odometer.
  ///
  /// In ar, this message translates to:
  /// **'{km} كم'**
  String odometer(String km);

  /// No description provided for @nextBooking.
  ///
  /// In ar, this message translates to:
  /// **'الحجز الجاي'**
  String get nextBooking;

  /// No description provided for @noBooking.
  ///
  /// In ar, this message translates to:
  /// **'مفيش حجز قادم'**
  String get noBooking;

  /// No description provided for @ourServices.
  ///
  /// In ar, this message translates to:
  /// **'الخدمات'**
  String get ourServices;

  /// No description provided for @myCars.
  ///
  /// In ar, this message translates to:
  /// **'عربياتي'**
  String get myCars;

  /// No description provided for @branches.
  ///
  /// In ar, this message translates to:
  /// **'الفروع'**
  String get branches;

  /// No description provided for @addCar.
  ///
  /// In ar, this message translates to:
  /// **'إضافة عربية'**
  String get addCar;

  /// No description provided for @carModel.
  ///
  /// In ar, this message translates to:
  /// **'الموديل'**
  String get carModel;

  /// No description provided for @carYear.
  ///
  /// In ar, this message translates to:
  /// **'سنة الصنع'**
  String get carYear;

  /// No description provided for @carPlate.
  ///
  /// In ar, this message translates to:
  /// **'رقم اللوحة'**
  String get carPlate;

  /// No description provided for @carOdometer.
  ///
  /// In ar, this message translates to:
  /// **'عداد الكيلومترات'**
  String get carOdometer;

  /// No description provided for @fieldRequired.
  ///
  /// In ar, this message translates to:
  /// **'الخانة دي مطلوبة'**
  String get fieldRequired;

  /// No description provided for @yearError.
  ///
  /// In ar, this message translates to:
  /// **'اكتب سنة صحيحة'**
  String get yearError;

  /// No description provided for @numberError.
  ///
  /// In ar, this message translates to:
  /// **'اكتب رقم صحيح'**
  String get numberError;

  /// No description provided for @stepCar.
  ///
  /// In ar, this message translates to:
  /// **'اختار العربية'**
  String get stepCar;

  /// No description provided for @stepServices.
  ///
  /// In ar, this message translates to:
  /// **'اختار الخدمة'**
  String get stepServices;

  /// No description provided for @stepBranch.
  ///
  /// In ar, this message translates to:
  /// **'اختار الفرع'**
  String get stepBranch;

  /// No description provided for @stepTime.
  ///
  /// In ar, this message translates to:
  /// **'اختار الميعاد'**
  String get stepTime;

  /// No description provided for @stepReview.
  ///
  /// In ar, this message translates to:
  /// **'راجع الحجز'**
  String get stepReview;

  /// No description provided for @stepOf.
  ///
  /// In ar, this message translates to:
  /// **'خطوة {current} من {total}'**
  String stepOf(String current, String total);

  /// No description provided for @branchClosed.
  ///
  /// In ar, this message translates to:
  /// **'الفرع قافل اليوم ده. اختار يوم تاني'**
  String get branchClosed;

  /// No description provided for @slotFull.
  ///
  /// In ar, this message translates to:
  /// **'كامل'**
  String get slotFull;

  /// No description provided for @slotTaken.
  ///
  /// In ar, this message translates to:
  /// **'الميعاد ده اتحجز حالًا. اختار ميعاد تاني'**
  String get slotTaken;

  /// No description provided for @estimatedTotal.
  ///
  /// In ar, this message translates to:
  /// **'الإجمالي المتوقع'**
  String get estimatedTotal;

  /// No description provided for @total.
  ///
  /// In ar, this message translates to:
  /// **'الإجمالي'**
  String get total;

  /// No description provided for @priceNote.
  ///
  /// In ar, this message translates to:
  /// **'أي شغل إضافي مش هيتنفذ غير بموافقتك.'**
  String get priceNote;

  /// No description provided for @confirmBooking.
  ///
  /// In ar, this message translates to:
  /// **'أكد الحجز'**
  String get confirmBooking;

  /// No description provided for @bookingDone.
  ///
  /// In ar, this message translates to:
  /// **'حجزك اتأكد'**
  String get bookingDone;

  /// No description provided for @bookingNumber.
  ///
  /// In ar, this message translates to:
  /// **'حجز رقم {id}'**
  String bookingNumber(String id);

  /// No description provided for @price.
  ///
  /// In ar, this message translates to:
  /// **'{amount} ج.م'**
  String price(String amount);

  /// No description provided for @minutes.
  ///
  /// In ar, this message translates to:
  /// **'{count} دقيقة'**
  String minutes(String count);

  /// No description provided for @statusConfirmed.
  ///
  /// In ar, this message translates to:
  /// **'حجز مؤكد'**
  String get statusConfirmed;

  /// No description provided for @statusReceived.
  ///
  /// In ar, this message translates to:
  /// **'العربية وصلت'**
  String get statusReceived;

  /// No description provided for @statusInProgress.
  ///
  /// In ar, this message translates to:
  /// **'تحت الصيانة'**
  String get statusInProgress;

  /// No description provided for @statusAwaitingApproval.
  ///
  /// In ar, this message translates to:
  /// **'في انتظار موافقتك'**
  String get statusAwaitingApproval;

  /// No description provided for @statusReady.
  ///
  /// In ar, this message translates to:
  /// **'جاهزة للاستلام'**
  String get statusReady;

  /// No description provided for @statusDelivered.
  ///
  /// In ar, this message translates to:
  /// **'تم التسليم'**
  String get statusDelivered;

  /// No description provided for @statusCancelled.
  ///
  /// In ar, this message translates to:
  /// **'ملغي'**
  String get statusCancelled;

  /// No description provided for @extraWorkTitle.
  ///
  /// In ar, this message translates to:
  /// **'الفني لقى شغل إضافي'**
  String get extraWorkTitle;

  /// No description provided for @approve.
  ///
  /// In ar, this message translates to:
  /// **'موافق'**
  String get approve;

  /// No description provided for @reject.
  ///
  /// In ar, this message translates to:
  /// **'مش موافق'**
  String get reject;

  /// No description provided for @extraApproved.
  ///
  /// In ar, this message translates to:
  /// **'وافقت على البند ده'**
  String get extraApproved;

  /// No description provided for @extraRejected.
  ///
  /// In ar, this message translates to:
  /// **'رفضت البند ده'**
  String get extraRejected;

  /// No description provided for @reschedule.
  ///
  /// In ar, this message translates to:
  /// **'تغيير الميعاد'**
  String get reschedule;

  /// No description provided for @cancelBooking.
  ///
  /// In ar, this message translates to:
  /// **'إلغاء الحجز'**
  String get cancelBooking;

  /// No description provided for @cancelQuestion.
  ///
  /// In ar, this message translates to:
  /// **'تلغي الحجز؟'**
  String get cancelQuestion;

  /// No description provided for @cancelBody.
  ///
  /// In ar, this message translates to:
  /// **'الميعاد هيبقى متاح لعميل تاني.'**
  String get cancelBody;

  /// No description provided for @bookingsEmpty.
  ///
  /// In ar, this message translates to:
  /// **'لسه مفيش حجوزات مفتوحة'**
  String get bookingsEmpty;

  /// No description provided for @recordsEmpty.
  ///
  /// In ar, this message translates to:
  /// **'سجل الصيانة هيظهر هنا بعد أول زيارة'**
  String get recordsEmpty;

  /// No description provided for @language.
  ///
  /// In ar, this message translates to:
  /// **'اللغة'**
  String get language;

  /// No description provided for @languageOther.
  ///
  /// In ar, this message translates to:
  /// **'English'**
  String get languageOther;

  /// No description provided for @logout.
  ///
  /// In ar, this message translates to:
  /// **'تسجيل الخروج'**
  String get logout;

  /// No description provided for @deleteAccount.
  ///
  /// In ar, this message translates to:
  /// **'حذف الحساب'**
  String get deleteAccount;

  /// No description provided for @deleteQuestion.
  ///
  /// In ar, this message translates to:
  /// **'تحذف حسابك؟'**
  String get deleteQuestion;

  /// No description provided for @deleteBody.
  ///
  /// In ar, this message translates to:
  /// **'بيانات عربياتك وحجوزاتك هتتمسح ومش هترجع.'**
  String get deleteBody;

  /// No description provided for @loadError.
  ///
  /// In ar, this message translates to:
  /// **'حصلت مشكلة في التحميل'**
  String get loadError;

  /// No description provided for @retry.
  ///
  /// In ar, this message translates to:
  /// **'جرب تاني'**
  String get retry;

  /// No description provided for @actionError.
  ///
  /// In ar, this message translates to:
  /// **'العملية ما تمتش. جرب تاني'**
  String get actionError;

  /// No description provided for @registerTitle.
  ///
  /// In ar, this message translates to:
  /// **'أول مرة معانا؟'**
  String get registerTitle;

  /// No description provided for @registerBody.
  ///
  /// In ar, this message translates to:
  /// **'كمل بياناتك مرة واحدة بس.'**
  String get registerBody;

  /// No description provided for @yourName.
  ///
  /// In ar, this message translates to:
  /// **'الاسم'**
  String get yourName;

  /// No description provided for @nameError.
  ///
  /// In ar, this message translates to:
  /// **'اكتب اسمك'**
  String get nameError;

  /// No description provided for @createAccount.
  ///
  /// In ar, this message translates to:
  /// **'إنشاء الحساب'**
  String get createAccount;

  /// No description provided for @otherContactTitle.
  ///
  /// In ar, this message translates to:
  /// **'عندنا حساب بالبيانات دي'**
  String get otherContactTitle;

  /// No description provided for @otherContactBody.
  ///
  /// In ar, this message translates to:
  /// **'أكد كمان على {method} المسجل عندنا عشان نفتحلك حسابك.'**
  String otherContactBody(String method);

  /// No description provided for @methodUnavailable.
  ///
  /// In ar, this message translates to:
  /// **'الدخول مش متاح دلوقتي. كلم المركز'**
  String get methodUnavailable;

  /// No description provided for @chassisNumber.
  ///
  /// In ar, this message translates to:
  /// **'رقم الشاسيه'**
  String get chassisNumber;

  /// No description provided for @chassisHelp.
  ///
  /// In ar, this message translates to:
  /// **'17 حرف ورقم، والعربيات القديمة أقل'**
  String get chassisHelp;

  /// No description provided for @chassisError.
  ///
  /// In ar, this message translates to:
  /// **'راجع رقم الشاسيه في الرخصة'**
  String get chassisError;

  /// No description provided for @engineNumber.
  ///
  /// In ar, this message translates to:
  /// **'رقم الموتور'**
  String get engineNumber;

  /// No description provided for @engineError.
  ///
  /// In ar, this message translates to:
  /// **'اكتب رقم الموتور زي ما هو في الرخصة'**
  String get engineError;

  /// No description provided for @carVerified.
  ///
  /// In ar, this message translates to:
  /// **'المركز طابق الأرقام'**
  String get carVerified;

  /// No description provided for @carNotVerified.
  ///
  /// In ar, this message translates to:
  /// **'المركز هيطابق الأرقام في أول زيارة'**
  String get carNotVerified;

  /// No description provided for @removeCar.
  ///
  /// In ar, this message translates to:
  /// **'شيل العربية من حسابي'**
  String get removeCar;

  /// No description provided for @removeCarQuestion.
  ///
  /// In ar, this message translates to:
  /// **'تشيل العربية؟'**
  String get removeCarQuestion;

  /// No description provided for @removeCarBody.
  ///
  /// In ar, this message translates to:
  /// **'تاريخ الصيانة هيفضل محفوظ عند المركز.'**
  String get removeCarBody;

  /// No description provided for @dueAtKm.
  ///
  /// In ar, this message translates to:
  /// **'{service} عند {km} كم'**
  String dueAtKm(String service, String km);

  /// No description provided for @dueOn.
  ///
  /// In ar, this message translates to:
  /// **'{service} يوم {day}'**
  String dueOn(String service, String day);

  /// No description provided for @nextServices.
  ///
  /// In ar, this message translates to:
  /// **'الصيانات الجاية'**
  String get nextServices;

  /// No description provided for @dueSoon.
  ///
  /// In ar, this message translates to:
  /// **'قربت'**
  String get dueSoon;

  /// No description provided for @history.
  ///
  /// In ar, this message translates to:
  /// **'تاريخ الصيانة'**
  String get history;

  /// No description provided for @historyEmpty.
  ///
  /// In ar, this message translates to:
  /// **'لسه مفيش زيارات للعربية دي'**
  String get historyEmpty;

  /// No description provided for @warranties.
  ///
  /// In ar, this message translates to:
  /// **'الضمان'**
  String get warranties;

  /// No description provided for @warrantyValid.
  ///
  /// In ar, this message translates to:
  /// **'ساري لحد {day}'**
  String warrantyValid(String day);

  /// No description provided for @warrantyEnded.
  ///
  /// In ar, this message translates to:
  /// **'انتهى {day}'**
  String warrantyEnded(String day);

  /// No description provided for @engineIs.
  ///
  /// In ar, this message translates to:
  /// **'موتور {number}'**
  String engineIs(String number);

  /// No description provided for @invoices.
  ///
  /// In ar, this message translates to:
  /// **'الفواتير'**
  String get invoices;

  /// No description provided for @invoicesEmpty.
  ///
  /// In ar, this message translates to:
  /// **'لسه مفيش فواتير'**
  String get invoicesEmpty;

  /// No description provided for @invoiceNumber.
  ///
  /// In ar, this message translates to:
  /// **'فاتورة {number}'**
  String invoiceNumber(String number);

  /// No description provided for @showInvoice.
  ///
  /// In ar, this message translates to:
  /// **'شوف الفاتورة'**
  String get showInvoice;

  /// No description provided for @paid.
  ///
  /// In ar, this message translates to:
  /// **'مدفوعة'**
  String get paid;

  /// No description provided for @leftToPay.
  ///
  /// In ar, this message translates to:
  /// **'باقي {amount}'**
  String leftToPay(String amount);

  /// No description provided for @discount.
  ///
  /// In ar, this message translates to:
  /// **'خصم'**
  String get discount;

  /// No description provided for @vatIncluded.
  ///
  /// In ar, this message translates to:
  /// **'منها ضريبة {rate}%'**
  String vatIncluded(String rate);

  /// No description provided for @credited.
  ///
  /// In ar, this message translates to:
  /// **'إشعار خصم'**
  String get credited;

  /// No description provided for @taxNumber.
  ///
  /// In ar, this message translates to:
  /// **'رقم التسجيل الضريبي {number}'**
  String taxNumber(String number);

  /// No description provided for @quantity.
  ///
  /// In ar, this message translates to:
  /// **'{name} × {count}'**
  String quantity(String name, String count);

  /// No description provided for @complaints.
  ///
  /// In ar, this message translates to:
  /// **'الشكاوى'**
  String get complaints;

  /// No description provided for @complaintsEmpty.
  ///
  /// In ar, this message translates to:
  /// **'لو في أي مشكلة ابعتلنا هنا وهنرد عليك'**
  String get complaintsEmpty;

  /// No description provided for @newComplaint.
  ///
  /// In ar, this message translates to:
  /// **'شكوى جديدة'**
  String get newComplaint;

  /// No description provided for @complaintSubject.
  ///
  /// In ar, this message translates to:
  /// **'الموضوع'**
  String get complaintSubject;

  /// No description provided for @complaintBody.
  ///
  /// In ar, this message translates to:
  /// **'احكيلنا حصل إيه'**
  String get complaintBody;

  /// No description provided for @complaintVisit.
  ///
  /// In ar, this message translates to:
  /// **'الزيارة'**
  String get complaintVisit;

  /// No description provided for @complaintNoVisit.
  ///
  /// In ar, this message translates to:
  /// **'مش على زيارة معينة'**
  String get complaintNoVisit;

  /// No description provided for @tooShort.
  ///
  /// In ar, this message translates to:
  /// **'اكتب تفاصيل أكتر'**
  String get tooShort;

  /// No description provided for @send.
  ///
  /// In ar, this message translates to:
  /// **'إرسال'**
  String get send;

  /// No description provided for @writeReply.
  ///
  /// In ar, this message translates to:
  /// **'اكتب رسالة'**
  String get writeReply;

  /// No description provided for @addPhoto.
  ///
  /// In ar, this message translates to:
  /// **'إضافة صورة'**
  String get addPhoto;

  /// No description provided for @ticketNew.
  ///
  /// In ar, this message translates to:
  /// **'جديدة'**
  String get ticketNew;

  /// No description provided for @ticketInProgress.
  ///
  /// In ar, this message translates to:
  /// **'شغالين عليها'**
  String get ticketInProgress;

  /// No description provided for @ticketWaiting.
  ///
  /// In ar, this message translates to:
  /// **'مستنيين ردك'**
  String get ticketWaiting;

  /// No description provided for @ticketResolved.
  ///
  /// In ar, this message translates to:
  /// **'اتحلت'**
  String get ticketResolved;

  /// No description provided for @theCenter.
  ///
  /// In ar, this message translates to:
  /// **'المركز'**
  String get theCenter;

  /// No description provided for @photos.
  ///
  /// In ar, this message translates to:
  /// **'الصور'**
  String get photos;

  /// No description provided for @rateTitle.
  ///
  /// In ar, this message translates to:
  /// **'الزيارة كانت عاملة إزاي؟'**
  String get rateTitle;

  /// No description provided for @rateComment.
  ///
  /// In ar, this message translates to:
  /// **'عايز تقول حاجة؟'**
  String get rateComment;

  /// No description provided for @rateSend.
  ///
  /// In ar, this message translates to:
  /// **'ابعت التقييم'**
  String get rateSend;

  /// No description provided for @rateDone.
  ///
  /// In ar, this message translates to:
  /// **'شكرًا على تقييمك'**
  String get rateDone;

  /// No description provided for @rateStars.
  ///
  /// In ar, this message translates to:
  /// **'{count} من 5'**
  String rateStars(String count);

  /// No description provided for @notices.
  ///
  /// In ar, this message translates to:
  /// **'التنبيهات'**
  String get notices;

  /// No description provided for @noticesEmpty.
  ///
  /// In ar, this message translates to:
  /// **'مفيش تنبيهات'**
  String get noticesEmpty;

  /// No description provided for @noticeApproval.
  ///
  /// In ar, this message translates to:
  /// **'محتاجين موافقتك على شغل إضافي في حجز {number}'**
  String noticeApproval(String number);

  /// No description provided for @noticeReady.
  ///
  /// In ar, this message translates to:
  /// **'عربيتك جاهزة للاستلام، حجز {number}'**
  String noticeReady(String number);

  /// No description provided for @noticeDelivered.
  ///
  /// In ar, this message translates to:
  /// **'استلمت عربيتك. قيم زيارتك، حجز {number}'**
  String noticeDelivered(String number);

  /// No description provided for @noticeMoved.
  ///
  /// In ar, this message translates to:
  /// **'المركز غير ميعاد حجز {number} لـ {time}'**
  String noticeMoved(String number, String time);

  /// No description provided for @noticeCancelled.
  ///
  /// In ar, this message translates to:
  /// **'المركز لغى حجز {number}'**
  String noticeCancelled(String number);

  /// No description provided for @noticeTomorrow.
  ///
  /// In ar, this message translates to:
  /// **'بكرة ميعاد صيانتك {time}'**
  String noticeTomorrow(String time);

  /// No description provided for @noticeInvoice.
  ///
  /// In ar, this message translates to:
  /// **'فاتورة {number} نزلت'**
  String noticeInvoice(String number);

  /// No description provided for @noticeReply.
  ///
  /// In ar, this message translates to:
  /// **'رد جديد على شكوى رقم {number}'**
  String noticeReply(String number);

  /// No description provided for @noticeDue.
  ///
  /// In ar, this message translates to:
  /// **'{plate} قربت على {service}'**
  String noticeDue(String plate, String service);

  /// No description provided for @statusNoShow.
  ///
  /// In ar, this message translates to:
  /// **'ما حضرتش'**
  String get statusNoShow;

  /// No description provided for @closed.
  ///
  /// In ar, this message translates to:
  /// **'إجازة'**
  String get closed;

  /// No description provided for @hoursRange.
  ///
  /// In ar, this message translates to:
  /// **'{open} لـ {close}'**
  String hoursRange(String open, String close);

  /// No description provided for @errorOffline.
  ///
  /// In ar, this message translates to:
  /// **'مفيش اتصال بالسيرفر. راجع النت'**
  String get errorOffline;

  /// No description provided for @errorPriceChanged.
  ///
  /// In ar, this message translates to:
  /// **'السعر اتغير. راجعه وأكد تاني'**
  String get errorPriceChanged;

  /// No description provided for @errorCarBooked.
  ///
  /// In ar, this message translates to:
  /// **'العربية دي ليها حجز في نفس الوقت'**
  String get errorCarBooked;

  /// No description provided for @errorTooManyBookings.
  ///
  /// In ar, this message translates to:
  /// **'عندك 5 حجوزات مفتوحة. ده الحد الأقصى'**
  String get errorTooManyBookings;

  /// No description provided for @errorBookingClosed.
  ///
  /// In ar, this message translates to:
  /// **'الحجز ده ما ينفعش يتغير دلوقتي. كلم الفرع'**
  String get errorBookingClosed;

  /// No description provided for @errorCarRegistered.
  ///
  /// In ar, this message translates to:
  /// **'العربية دي مسجلة عند المركز باسم حد تاني. كلم المركز'**
  String get errorCarRegistered;

  /// No description provided for @errorCarAdded.
  ///
  /// In ar, this message translates to:
  /// **'العربية دي عندك في الحساب'**
  String get errorCarAdded;

  /// No description provided for @errorEngineUsed.
  ///
  /// In ar, this message translates to:
  /// **'رقم الموتور ده مسجل على عربية تانية. راجعه أو كلم المركز'**
  String get errorEngineUsed;

  /// No description provided for @errorCarYear.
  ///
  /// In ar, this message translates to:
  /// **'سنة الصنع مش مناسبة للموديل ده'**
  String get errorCarYear;

  /// No description provided for @errorCarBusy.
  ///
  /// In ar, this message translates to:
  /// **'العربية ليها حجز مفتوح'**
  String get errorCarBusy;

  /// No description provided for @errorCarInService.
  ///
  /// In ar, this message translates to:
  /// **'استلم عربيتك الأول'**
  String get errorCarInService;

  /// No description provided for @errorWait.
  ///
  /// In ar, this message translates to:
  /// **'استنى شوية قبل ما تطلب كود تاني'**
  String get errorWait;

  /// No description provided for @errorContactUsed.
  ///
  /// In ar, this message translates to:
  /// **'البيانات دي مستخدمة في حساب تاني'**
  String get errorContactUsed;

  /// No description provided for @errorAnswered.
  ///
  /// In ar, this message translates to:
  /// **'البند ده اترد عليه خلاص'**
  String get errorAnswered;

  /// No description provided for @errorPhoto.
  ///
  /// In ar, this message translates to:
  /// **'ابعت صورة JPG أو PNG أصغر من 10 ميجا'**
  String get errorPhoto;

  /// No description provided for @serviceDueNow.
  ///
  /// In ar, this message translates to:
  /// **'الصيانة مستحقة دلوقتي'**
  String get serviceDueNow;

  /// No description provided for @offersTitle.
  ///
  /// In ar, this message translates to:
  /// **'عروض ليك'**
  String get offersTitle;

  /// No description provided for @offerPercent.
  ///
  /// In ar, this message translates to:
  /// **'خصم {percent}%'**
  String offerPercent(String percent);

  /// No description provided for @offerUntil.
  ///
  /// In ar, this message translates to:
  /// **'احجز لحد {day}'**
  String offerUntil(String day);

  /// No description provided for @recallTitle.
  ///
  /// In ar, this message translates to:
  /// **'الشركة طلبت عربيتك لإصلاح: {title}'**
  String recallTitle(String title);

  /// No description provided for @recallFree.
  ///
  /// In ar, this message translates to:
  /// **'الإصلاح مجاني'**
  String get recallFree;

  /// No description provided for @recallCall.
  ///
  /// In ar, this message translates to:
  /// **'كلم الفرع عشان تحدد ميعاد'**
  String get recallCall;

  /// No description provided for @recallBook.
  ///
  /// In ar, this message translates to:
  /// **'احجز الإصلاح'**
  String get recallBook;

  /// No description provided for @marketingTitle.
  ///
  /// In ar, this message translates to:
  /// **'ابعتولي العروض والخصومات'**
  String get marketingTitle;

  /// No description provided for @marketingBody.
  ///
  /// In ar, this message translates to:
  /// **'تقدر توقفها في أي وقت'**
  String get marketingBody;

  /// No description provided for @inspectionTitle.
  ///
  /// In ar, this message translates to:
  /// **'حالة العربية وقت الاستلام'**
  String get inspectionTitle;

  /// No description provided for @inspectionAsk.
  ///
  /// In ar, this message translates to:
  /// **'راجعها وأكدها. لو في حاجة غلط أو ناقصة، قول للاستقبال'**
  String get inspectionAsk;

  /// No description provided for @fuelLevel.
  ///
  /// In ar, this message translates to:
  /// **'البنزين'**
  String get fuelLevel;

  /// No description provided for @fuelOf.
  ///
  /// In ar, this message translates to:
  /// **'{count} من 8'**
  String fuelOf(String count);

  /// No description provided for @damagesNone.
  ///
  /// In ar, this message translates to:
  /// **'مفيش خبطات ولا خدوش'**
  String get damagesNone;

  /// No description provided for @belongings.
  ///
  /// In ar, this message translates to:
  /// **'حاجات سبتها جوه: {list}'**
  String belongings(String list);

  /// No description provided for @inspectionConfirm.
  ///
  /// In ar, this message translates to:
  /// **'تمام، دي حالة عربيتي'**
  String get inspectionConfirm;

  /// No description provided for @inspectionConfirmed.
  ///
  /// In ar, this message translates to:
  /// **'اتأكدت يوم {day}'**
  String inspectionConfirmed(String day);

  /// No description provided for @damageFront.
  ///
  /// In ar, this message translates to:
  /// **'قدام'**
  String get damageFront;

  /// No description provided for @damageBack.
  ///
  /// In ar, this message translates to:
  /// **'ورا'**
  String get damageBack;

  /// No description provided for @damageRight.
  ///
  /// In ar, this message translates to:
  /// **'الجنب اليمين'**
  String get damageRight;

  /// No description provided for @damageLeft.
  ///
  /// In ar, this message translates to:
  /// **'الجنب الشمال'**
  String get damageLeft;

  /// No description provided for @damageRoof.
  ///
  /// In ar, this message translates to:
  /// **'السقف'**
  String get damageRoof;

  /// No description provided for @damageGlass.
  ///
  /// In ar, this message translates to:
  /// **'الإزاز'**
  String get damageGlass;

  /// No description provided for @damageWheels.
  ///
  /// In ar, this message translates to:
  /// **'الجنوط والكاوتش'**
  String get damageWheels;

  /// No description provided for @damageInterior.
  ///
  /// In ar, this message translates to:
  /// **'من جوه'**
  String get damageInterior;

  /// No description provided for @documents.
  ///
  /// In ar, this message translates to:
  /// **'الرخصة والتأمين'**
  String get documents;

  /// No description provided for @documentsNote.
  ///
  /// In ar, this message translates to:
  /// **'هنفكرك قبلها بشهر وقبلها بأسبوع'**
  String get documentsNote;

  /// No description provided for @licenceEnds.
  ///
  /// In ar, this message translates to:
  /// **'الرخصة بتخلص'**
  String get licenceEnds;

  /// No description provided for @insuranceEnds.
  ///
  /// In ar, this message translates to:
  /// **'التأمين بيخلص'**
  String get insuranceEnds;

  /// No description provided for @addDate.
  ///
  /// In ar, this message translates to:
  /// **'ضيف التاريخ'**
  String get addDate;

  /// No description provided for @clearDate.
  ///
  /// In ar, this message translates to:
  /// **'امسح التاريخ'**
  String get clearDate;

  /// No description provided for @invoicePdf.
  ///
  /// In ar, this message translates to:
  /// **'الفاتورة PDF'**
  String get invoicePdf;

  /// No description provided for @noticeCheckIn.
  ///
  /// In ar, this message translates to:
  /// **'راجع حالة عربيتك وقت الاستلام وأكدها، حجز رقم {number}'**
  String noticeCheckIn(String number);

  /// No description provided for @noticeDeclined.
  ///
  /// In ar, this message translates to:
  /// **'{plate} لسه محتاجة: {items}'**
  String noticeDeclined(String plate, String items);

  /// No description provided for @noticeRecall.
  ///
  /// In ar, this message translates to:
  /// **'الشركة طلبت عربيتك {plate} لإصلاح مجاني: {title}'**
  String noticeRecall(String plate, String title);

  /// No description provided for @noticeLicence.
  ///
  /// In ar, this message translates to:
  /// **'رخصة {plate} بتخلص {day}'**
  String noticeLicence(String plate, String day);

  /// No description provided for @noticeInsurance.
  ///
  /// In ar, this message translates to:
  /// **'تأمين {plate} بيخلص {day}'**
  String noticeInsurance(String plate, String day);

  /// No description provided for @errorOfferGone.
  ///
  /// In ar, this message translates to:
  /// **'العرض ده خلص أو اتستخدم. راجع السعر وأكد تاني'**
  String get errorOfferGone;

  /// No description provided for @errorInspectionChanged.
  ///
  /// In ar, this message translates to:
  /// **'المركز عدل البيانات. راجعها تاني'**
  String get errorInspectionChanged;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['ar', 'en'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'ar':
      return AppLocalizationsAr();
    case 'en':
      return AppLocalizationsEn();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}

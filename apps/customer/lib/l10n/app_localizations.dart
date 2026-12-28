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
  /// **'بعتنا كود من 4 أرقام على {method}'**
  String codeSentBy(String method);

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

  /// No description provided for @hours.
  ///
  /// In ar, this message translates to:
  /// **'من {open} لـ {close}، والجمعة إجازة'**
  String hours(String open, String close);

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

import 'package:flutter/widgets.dart';
import 'package:intl/intl.dart';

import 'data/models.dart';
import 'l10n/app_localizations.dart';

/// Formatting shared by all screens. Digits are always 0-9, the way prices,
/// plates and phone numbers are usually typed in Egyptian apps.
extension FormatContext on BuildContext {
  AppLocalizations get l10n => AppLocalizations.of(this);

  String get _language => Localizations.localeOf(this).languageCode;

  String text(LocalizedText value) => value.of(_language);

  /// Joins short facts with the comma of the current language.
  String join(Iterable<String> parts) =>
      parts.join(_language == 'ar' ? '، ' : ', ');

  String money(int pounds) => l10n.price(number(pounds));

  String number(int value) => NumberFormat('#,##0', 'en').format(value);

  String date(DateTime value) =>
      westernDigits(DateFormat('EEEE d MMMM', _language).format(value));

  String fullDate(DateTime value) =>
      westernDigits(DateFormat('d MMMM y', _language).format(value));

  String weekday(DateTime value) => DateFormat('EEE', _language).format(value);

  String time(DateTime value) =>
      westernDigits(DateFormat('h:mm a', _language).format(value));

  String hour(int hour) => time(DateTime(2000, 1, 1, hour));

  String otpMethod(OtpMethod method) => switch (method) {
    OtpMethod.whatsapp => l10n.methodWhatsapp,
    OtpMethod.sms => l10n.methodSms,
    OtpMethod.email => l10n.methodEmail,
  };

  String bookingStatus(BookingStatus status) => switch (status) {
    BookingStatus.confirmed => l10n.statusConfirmed,
    BookingStatus.received => l10n.statusReceived,
    BookingStatus.inProgress => l10n.statusInProgress,
    BookingStatus.awaitingApproval => l10n.statusAwaitingApproval,
    BookingStatus.ready => l10n.statusReady,
    BookingStatus.delivered => l10n.statusDelivered,
    BookingStatus.cancelled => l10n.statusCancelled,
  };
}

/// Replaces Arabic-Indic digits with 0-9. Also used on typed input, since
/// Arabic keyboards can produce either form.
String westernDigits(String input) => input.replaceAllMapped(
  RegExp('[\u0660-\u0669]'),
  (m) => String.fromCharCode(m[0]!.codeUnitAt(0) - 0x0660 + 0x30),
);

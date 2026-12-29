import 'package:flutter/widgets.dart';
import 'package:intl/intl.dart';

import 'data/models.dart';
import 'data/repository.dart';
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

  String money(num pounds) => l10n.price(number(pounds));

  String number(num value) => NumberFormat('#,##0.##', 'en').format(value);

  String date(DateTime value) =>
      westernDigits(DateFormat('EEEE d MMMM', _language).format(value));

  String fullDate(DateTime value) =>
      westernDigits(DateFormat('d MMMM y', _language).format(value));

  String weekday(DateTime value) => DateFormat('EEE', _language).format(value);

  String time(DateTime value) =>
      westernDigits(DateFormat('h:mm a', _language).format(value));

  String minuteOfDay(int minute) =>
      time(DateTime(2000, 1, 1, minute ~/ 60, minute % 60));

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
    BookingStatus.noShow => l10n.statusNoShow,
  };

  String ticketStatus(TicketStatus status) => switch (status) {
    TicketStatus.open => l10n.ticketNew,
    TicketStatus.inProgress => l10n.ticketInProgress,
    TicketStatus.waitingCustomer => l10n.ticketWaiting,
    TicketStatus.resolved => l10n.ticketResolved,
  };

  String due(ServiceDue due) => switch (due) {
    ServiceDue(:final atKm?) => l10n.dueAtKm(text(due.service), number(atKm)),
    ServiceDue(:final onDay?) => l10n.dueOn(text(due.service), fullDate(onDay)),
    _ => text(due.service),
  };

  String damagePlace(DamagePlace place) => switch (place) {
    DamagePlace.front => l10n.damageFront,
    DamagePlace.back => l10n.damageBack,
    DamagePlace.right => l10n.damageRight,
    DamagePlace.left => l10n.damageLeft,
    DamagePlace.roof => l10n.damageRoof,
    DamagePlace.glass => l10n.damageGlass,
    DamagePlace.wheels => l10n.damageWheels,
    DamagePlace.interior => l10n.damageInterior,
  };

  /// What to tell the customer when the server refused.
  String error(Object error) => switch (error) {
    ApiException(:final code) => switch (code) {
      ApiException.slotUnavailable => l10n.slotTaken,
      ApiException.wrongCode => l10n.codeError,
      'offline' => l10n.errorOffline,
      'method_unavailable' || 'sign_in_not_ready' => l10n.methodUnavailable,
      'price_changed' => l10n.errorPriceChanged,
      'offer_gone' => l10n.errorOfferGone,
      'inspection_changed' => l10n.errorInspectionChanged,
      'car_already_booked' => l10n.errorCarBooked,
      'too_many_bookings' => l10n.errorTooManyBookings,
      'booking_closed' => l10n.errorBookingClosed,
      'car_registered' => l10n.errorCarRegistered,
      'car_already_added' => l10n.errorCarAdded,
      'engine_in_use' => l10n.errorEngineUsed,
      'year_not_in_model' => l10n.errorCarYear,
      'car_has_bookings' => l10n.errorCarBusy,
      'car_in_service' => l10n.errorCarInService,
      'wait_to_resend' || 'too_many_codes' || 'http_429' => l10n.errorWait,
      'contact_in_use' => l10n.errorContactUsed,
      'already_answered' => l10n.errorAnswered,
      'invalid_photo' || 'http_413' => l10n.errorPhoto,
      _ => l10n.actionError,
    },
    _ => l10n.actionError,
  };
}

/// Replaces Arabic-Indic digits with 0-9. Also used on typed input, since
/// Arabic keyboards can produce either form.
String westernDigits(String input) => input.replaceAllMapped(
  RegExp('[\u0660-\u0669]'),
  (m) => String.fromCharCode(m[0]!.codeUnitAt(0) - 0x0660 + 0x30),
);

/// Keeps a code such as 2026-1001 in one piece inside Arabic text, which would
/// otherwise swap the parts around the hyphen.
String ltr(String code) => '\u2066$code\u2069';

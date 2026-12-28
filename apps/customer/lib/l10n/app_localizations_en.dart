// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get loginTitle => 'Welcome';

  @override
  String get loginPhoneHint => 'Mobile number';

  @override
  String get loginEmailHint => 'Email';

  @override
  String get loginPhoneError => 'Enter an 11-digit Egyptian mobile number';

  @override
  String get loginEmailError => 'Enter a valid email';

  @override
  String sendCodeBy(String method) {
    return 'Send code by $method';
  }

  @override
  String get methodWhatsapp => 'WhatsApp';

  @override
  String get methodSms => 'SMS';

  @override
  String get methodEmail => 'email';

  @override
  String get codeTitle => 'Enter the code';

  @override
  String codeSentBy(String method) {
    return 'We sent a 4-digit code by $method';
  }

  @override
  String get codeError => 'That code is not right. Check it and try again';

  @override
  String codeFallback(String method) {
    return 'No code? Send it by $method';
  }

  @override
  String codeDemo(String code) {
    return 'Demo version, type $code';
  }

  @override
  String get confirm => 'Confirm';

  @override
  String get back => 'Back';

  @override
  String get next => 'Next';

  @override
  String get save => 'Save';

  @override
  String get keep => 'Keep it';

  @override
  String get navHome => 'Home';

  @override
  String get navBookings => 'Bookings';

  @override
  String get navRecords => 'History';

  @override
  String get navAccount => 'Account';

  @override
  String get bookNow => 'Book a service';

  @override
  String serviceDueIn(String km) {
    return 'Next service in $km km';
  }

  @override
  String serviceOverdue(String km) {
    return 'Service overdue by $km km';
  }

  @override
  String odometer(String km) {
    return '$km km';
  }

  @override
  String get nextBooking => 'Next booking';

  @override
  String get noBooking => 'No upcoming booking';

  @override
  String get ourServices => 'Services';

  @override
  String get myCars => 'My cars';

  @override
  String get branches => 'Branches';

  @override
  String get addCar => 'Add a car';

  @override
  String get carModel => 'Model';

  @override
  String get carYear => 'Year';

  @override
  String get carPlate => 'Plate number';

  @override
  String get carOdometer => 'Odometer (km)';

  @override
  String get fieldRequired => 'This field is required';

  @override
  String get yearError => 'Enter a valid year';

  @override
  String get numberError => 'Enter a number';

  @override
  String get stepCar => 'Choose the car';

  @override
  String get stepServices => 'Choose services';

  @override
  String get stepBranch => 'Choose the branch';

  @override
  String get stepTime => 'Choose the time';

  @override
  String get stepReview => 'Review the booking';

  @override
  String stepOf(String current, String total) {
    return 'Step $current of $total';
  }

  @override
  String get branchClosed => 'The branch is closed that day. Pick another day';

  @override
  String get slotFull => 'Full';

  @override
  String get slotTaken => 'That time was just taken. Pick another one';

  @override
  String get estimatedTotal => 'Estimated total';

  @override
  String get total => 'Total';

  @override
  String get priceNote => 'No extra work is done without your approval.';

  @override
  String get confirmBooking => 'Confirm booking';

  @override
  String get bookingDone => 'Your booking is confirmed';

  @override
  String bookingNumber(String id) {
    return 'Booking $id';
  }

  @override
  String price(String amount) {
    return 'EGP $amount';
  }

  @override
  String minutes(String count) {
    return '$count min';
  }

  @override
  String get statusConfirmed => 'Confirmed';

  @override
  String get statusReceived => 'Car received';

  @override
  String get statusInProgress => 'In service';

  @override
  String get statusAwaitingApproval => 'Needs your approval';

  @override
  String get statusReady => 'Ready for pickup';

  @override
  String get statusDelivered => 'Delivered';

  @override
  String get statusCancelled => 'Cancelled';

  @override
  String get extraWorkTitle => 'The technician found extra work';

  @override
  String get approve => 'Approve';

  @override
  String get reject => 'Decline';

  @override
  String get extraApproved => 'You approved this';

  @override
  String get extraRejected => 'You declined this';

  @override
  String get reschedule => 'Change time';

  @override
  String get cancelBooking => 'Cancel booking';

  @override
  String get cancelQuestion => 'Cancel this booking?';

  @override
  String get cancelBody => 'The time will open up for another customer.';

  @override
  String get bookingsEmpty => 'No open bookings yet';

  @override
  String get recordsEmpty =>
      'Your service history appears here after the first visit';

  @override
  String hours(String open, String close) {
    return '$open to $close, closed Friday';
  }

  @override
  String get language => 'Language';

  @override
  String get languageOther => 'العربية';

  @override
  String get logout => 'Log out';

  @override
  String get deleteAccount => 'Delete account';

  @override
  String get deleteQuestion => 'Delete your account?';

  @override
  String get deleteBody => 'Your cars and bookings will be erased for good.';

  @override
  String get loadError => 'Something went wrong while loading';

  @override
  String get retry => 'Try again';

  @override
  String get actionError => 'That did not go through. Try again';
}

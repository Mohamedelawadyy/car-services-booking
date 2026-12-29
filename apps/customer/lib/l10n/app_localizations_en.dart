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
  String codeSentBy(String count, String method) {
    return 'We sent a $count-digit code by $method';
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

  @override
  String get registerTitle => 'New here?';

  @override
  String get registerBody => 'Fill in your details once.';

  @override
  String get yourName => 'Name';

  @override
  String get nameError => 'Enter your name';

  @override
  String get createAccount => 'Create account';

  @override
  String get otherContactTitle => 'We know this contact';

  @override
  String otherContactBody(String method) {
    return 'Confirm the $method we have on file too, to open your account.';
  }

  @override
  String get methodUnavailable =>
      'Signing in is not available now. Call the center';

  @override
  String get chassisNumber => 'Chassis number';

  @override
  String get chassisHelp => '17 letters and digits, fewer on older cars';

  @override
  String get chassisError => 'Check the chassis number on the licence';

  @override
  String get engineNumber => 'Engine number';

  @override
  String get engineError => 'Enter the engine number as on the licence';

  @override
  String get carVerified => 'Numbers checked by the center';

  @override
  String get carNotVerified =>
      'The center checks the numbers on the first visit';

  @override
  String get removeCar => 'Remove this car';

  @override
  String get removeCarQuestion => 'Remove this car?';

  @override
  String get removeCarBody => 'The center keeps its service history.';

  @override
  String dueAtKm(String service, String km) {
    return '$service at $km km';
  }

  @override
  String dueOn(String service, String day) {
    return '$service on $day';
  }

  @override
  String get nextServices => 'Coming up';

  @override
  String get dueSoon => 'Soon';

  @override
  String get history => 'Service history';

  @override
  String get historyEmpty => 'No visits for this car yet';

  @override
  String get warranties => 'Warranties';

  @override
  String warrantyValid(String day) {
    return 'Valid until $day';
  }

  @override
  String warrantyEnded(String day) {
    return 'Ended $day';
  }

  @override
  String engineIs(String number) {
    return 'Engine $number';
  }

  @override
  String get invoices => 'Invoices';

  @override
  String get invoicesEmpty => 'No invoices yet';

  @override
  String invoiceNumber(String number) {
    return 'Invoice $number';
  }

  @override
  String get showInvoice => 'Show the invoice';

  @override
  String get paid => 'Paid';

  @override
  String leftToPay(String amount) {
    return '$amount left to pay';
  }

  @override
  String get discount => 'Discount';

  @override
  String vatIncluded(String rate) {
    return 'Of which $rate% VAT';
  }

  @override
  String get credited => 'Credit note';

  @override
  String taxNumber(String number) {
    return 'Tax number $number';
  }

  @override
  String quantity(String name, String count) {
    return '$name × $count';
  }

  @override
  String get complaints => 'Complaints';

  @override
  String get complaintsEmpty => 'If something is wrong, write to us here';

  @override
  String get newComplaint => 'New complaint';

  @override
  String get complaintSubject => 'Subject';

  @override
  String get complaintBody => 'Tell us what happened';

  @override
  String get complaintVisit => 'Visit';

  @override
  String get complaintNoVisit => 'Not about a visit';

  @override
  String get tooShort => 'Write a little more';

  @override
  String get send => 'Send';

  @override
  String get writeReply => 'Write a message';

  @override
  String get addPhoto => 'Add a photo';

  @override
  String get ticketNew => 'New';

  @override
  String get ticketInProgress => 'In progress';

  @override
  String get ticketWaiting => 'Waiting for you';

  @override
  String get ticketResolved => 'Solved';

  @override
  String get theCenter => 'The center';

  @override
  String get photos => 'Photos';

  @override
  String get rateTitle => 'How was the visit?';

  @override
  String get rateComment => 'Anything to add?';

  @override
  String get rateSend => 'Send rating';

  @override
  String get rateDone => 'Thank you for the rating';

  @override
  String rateStars(String count) {
    return '$count of 5';
  }

  @override
  String get notices => 'Notifications';

  @override
  String get noticesEmpty => 'No notifications';

  @override
  String noticeApproval(String number) {
    return 'Booking $number needs your approval for extra work';
  }

  @override
  String noticeReady(String number) {
    return 'Your car is ready, booking $number';
  }

  @override
  String noticeDelivered(String number) {
    return 'You have your car back. Rate your visit, booking $number';
  }

  @override
  String noticeMoved(String number, String time) {
    return 'The center moved booking $number to $time';
  }

  @override
  String noticeCancelled(String number) {
    return 'The center cancelled booking $number';
  }

  @override
  String noticeTomorrow(String time) {
    return 'Your service is tomorrow, $time';
  }

  @override
  String noticeInvoice(String number) {
    return 'Invoice $number is out';
  }

  @override
  String noticeReply(String number) {
    return 'New answer to complaint $number';
  }

  @override
  String noticeDue(String plate, String service) {
    return '$plate is due soon: $service';
  }

  @override
  String get statusNoShow => 'Missed';

  @override
  String get closed => 'Closed';

  @override
  String hoursRange(String open, String close) {
    return '$open to $close';
  }

  @override
  String get errorOffline => 'No connection to the server. Check your internet';

  @override
  String get errorPriceChanged =>
      'The price has changed. Check it and confirm again';

  @override
  String get errorCarBooked => 'This car has a booking at that time';

  @override
  String get errorTooManyBookings =>
      'You have 5 open bookings, which is the limit';

  @override
  String get errorBookingClosed =>
      'This booking can no longer be changed. Call the branch';

  @override
  String get errorCarRegistered =>
      'This car is registered to someone else. Call the center';

  @override
  String get errorCarAdded => 'You already have this car';

  @override
  String get errorEngineUsed =>
      'This engine number is on another car. Check it or call the center';

  @override
  String get errorCarYear => 'This model was not made in that year';

  @override
  String get errorCarBusy => 'This car has an open booking';

  @override
  String get errorCarInService => 'Pick up your car first';

  @override
  String get errorWait => 'Wait a little before asking for another code';

  @override
  String get errorContactUsed => 'Another account uses this contact';

  @override
  String get errorAnswered => 'This was already answered';

  @override
  String get errorPhoto => 'Send a JPG or PNG photo under 10 MB';

  @override
  String get serviceDueNow => 'Service is due now';

  @override
  String get offersTitle => 'Offers for you';

  @override
  String offerPercent(String percent) {
    return '$percent% off';
  }

  @override
  String offerUntil(String day) {
    return 'Book by $day';
  }

  @override
  String recallTitle(String title) {
    return 'Recall for your car: $title';
  }

  @override
  String get recallFree => 'The repair is free';

  @override
  String get recallCall => 'Call the branch to set a time';

  @override
  String get recallBook => 'Book the repair';

  @override
  String get marketingTitle => 'Send me offers and discounts';

  @override
  String get marketingBody => 'You can stop them at any time';

  @override
  String get inspectionTitle => 'Your car on arrival';

  @override
  String get inspectionAsk =>
      'Check it and confirm. If something is wrong or missing, tell the reception';

  @override
  String get fuelLevel => 'Fuel';

  @override
  String fuelOf(String count) {
    return '$count of 8';
  }

  @override
  String get damagesNone => 'No damage';

  @override
  String belongings(String list) {
    return 'Left inside: $list';
  }

  @override
  String get inspectionConfirm => 'Yes, this is right';

  @override
  String inspectionConfirmed(String day) {
    return 'Confirmed on $day';
  }

  @override
  String get damageFront => 'Front';

  @override
  String get damageBack => 'Back';

  @override
  String get damageRight => 'Right side';

  @override
  String get damageLeft => 'Left side';

  @override
  String get damageRoof => 'Roof';

  @override
  String get damageGlass => 'Glass';

  @override
  String get damageWheels => 'Wheels and tires';

  @override
  String get damageInterior => 'Interior';

  @override
  String get documents => 'Licence and insurance';

  @override
  String get documentsNote => 'We remind you a month and a week before';

  @override
  String get licenceEnds => 'Licence ends';

  @override
  String get insuranceEnds => 'Insurance ends';

  @override
  String get addDate => 'Add the date';

  @override
  String get clearDate => 'Remove the date';

  @override
  String get invoicePdf => 'Invoice as PDF';

  @override
  String noticeCheckIn(String number) {
    return 'Check how your car was on arrival, and confirm it, booking $number';
  }

  @override
  String noticeDeclined(String plate, String items) {
    return '$plate still needs: $items';
  }

  @override
  String noticeRecall(String plate, String title) {
    return '$plate is under recall for a free repair: $title';
  }

  @override
  String noticeLicence(String plate, String day) {
    return 'The licence of $plate ends on $day';
  }

  @override
  String noticeInsurance(String plate, String day) {
    return 'The insurance of $plate ends on $day';
  }

  @override
  String get errorOfferGone =>
      'This offer is over or was used. Check the price and confirm again';

  @override
  String get errorInspectionChanged => 'The center changed it. Check it again';
}

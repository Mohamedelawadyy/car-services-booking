import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/models.dart';
import '../format.dart';
import '../widgets/common.dart';
import 'booking_flow.dart';
import 'bookings_page.dart';
import 'cars_page.dart';
import 'invoices_page.dart';
import 'tickets_page.dart';

class NoticesButton extends StatelessWidget {
  const NoticesButton({super.key});

  @override
  Widget build(BuildContext context) {
    final unread = AppScope.of(context).unreadNotices;
    return IconButton(
      tooltip: context.l10n.notices,
      color: DefaultTextStyle.of(context).style.color,
      onPressed: () => Navigator.push(
        context,
        MaterialPageRoute<void>(builder: (_) => const NoticesPage()),
      ),
      icon: Badge.count(
        count: unread,
        isLabelVisible: unread > 0,
        child: const Icon(Icons.notifications_outlined),
      ),
    );
  }
}

class NoticesPage extends StatefulWidget {
  const NoticesPage({super.key});

  @override
  State<NoticesPage> createState() => _NoticesPageState();
}

class _NoticesPageState extends State<NoticesPage> {
  /// As they were on opening, so the new ones stay marked while reading.
  late final List<Notice> _notices;

  @override
  void initState() {
    super.initState();
    final state = AppScope.read(context);
    _notices = state.notices;
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      try {
        await state.markNoticesRead();
      } catch (error) {
        // They stay marked as new, and the next visit tries again.
        debugPrint('Marking notices failed: $error');
      }
    });
  }

  void _open(Notice notice) {
    final state = AppScope.read(context);
    if (notice.kind == NoticeKind.campaign) {
      openBooking(context, service: state.serviceById(notice.serviceId));
      return;
    }
    final id = notice.targetId;
    if (id == null) return;
    final car = state.vehicleById(id);
    // The notice can be newer than the car's data on this phone.
    if (car != null) unawaited(state.catchUp(everything: true));
    final page = switch (notice.kind) {
      NoticeKind.invoiceIssued => InvoicePage(id),
      NoticeKind.ticketReply => const TicketsPage(),
      NoticeKind.serviceDue ||
      NoticeKind.recall ||
      NoticeKind.licenceEnds ||
      NoticeKind.insuranceEnds => car == null ? null : CarPage(car),
      _ => BookingPage(bookingId: id),
    };
    if (page == null) return;
    Navigator.push(context, MaterialPageRoute<void>(builder: (_) => page));
  }

  String _text(Notice notice) {
    final l10n = context.l10n;
    final start = notice.start;
    final title = notice.title == null ? '' : context.text(notice.title!);
    final day = start == null ? '' : context.fullDate(start);
    final time = start == null
        ? ''
        : context.join([context.date(start), context.time(start)]);
    return switch (notice.kind) {
      NoticeKind.approvalNeeded => l10n.noticeApproval(notice.number),
      NoticeKind.carReady => l10n.noticeReady(notice.number),
      NoticeKind.carDelivered => l10n.noticeDelivered(notice.number),
      NoticeKind.bookingMoved => l10n.noticeMoved(notice.number, time),
      NoticeKind.bookingCancelled => l10n.noticeCancelled(notice.number),
      NoticeKind.bookingTomorrow => l10n.noticeTomorrow(time),
      NoticeKind.invoiceIssued => l10n.noticeInvoice(ltr(notice.number)),
      NoticeKind.ticketReply => l10n.noticeReply(notice.number),
      NoticeKind.serviceDue => l10n.noticeDue(
        notice.number,
        notice.service == null ? '' : context.text(notice.service!),
      ),
      NoticeKind.checkIn => l10n.noticeCheckIn(notice.number),
      NoticeKind.declinedWork => l10n.noticeDeclined(notice.number, title),
      NoticeKind.campaign => title,
      NoticeKind.recall => l10n.noticeRecall(notice.number, title),
      NoticeKind.licenceEnds => l10n.noticeLicence(notice.number, day),
      NoticeKind.insuranceEnds => l10n.noticeInsurance(notice.number, day),
    };
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(context.l10n.notices)),
    body: ListView(
      padding: const EdgeInsets.all(pagePadding),
      children: [
        if (_notices.isEmpty)
          EmptyMessage(
            icon: Icons.notifications_none,
            text: context.l10n.noticesEmpty,
          ),
        for (final notice in _notices)
          Card(
            margin: const EdgeInsets.only(bottom: 12),
            child: ListTile(
              leading: Badge(
                isLabelVisible: !notice.read,
                child: Icon(_icon(notice.kind)),
              ),
              title: Text(_text(notice)),
              subtitle: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (notice.body case final body?) Text(context.text(body)),
                  Text(
                    context.join([
                      context.fullDate(notice.at),
                      context.time(notice.at),
                    ]),
                  ),
                ],
              ),
              onTap: () => _open(notice),
            ),
          ),
      ],
    ),
  );
}

IconData _icon(NoticeKind kind) => switch (kind) {
  NoticeKind.approvalNeeded => Icons.help_outline,
  NoticeKind.carReady => Icons.check_circle_outline,
  NoticeKind.carDelivered => Icons.star_border,
  NoticeKind.invoiceIssued => Icons.receipt_long_outlined,
  NoticeKind.ticketReply => Icons.chat_outlined,
  NoticeKind.serviceDue || NoticeKind.declinedWork => Icons.build_outlined,
  NoticeKind.checkIn => Icons.fact_check_outlined,
  NoticeKind.campaign => Icons.local_offer_outlined,
  NoticeKind.recall => Icons.warning_amber,
  _ => Icons.calendar_today_outlined,
};

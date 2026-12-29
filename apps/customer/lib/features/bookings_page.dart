import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/models.dart';
import '../format.dart';
import '../widgets/common.dart';
import 'booking_flow.dart';
import 'cars_page.dart';
import 'inspection_card.dart';
import 'invoices_page.dart';
import 'slot_picker.dart';

class BookingsPage extends StatelessWidget {
  const BookingsPage({super.key});

  @override
  Widget build(BuildContext context) => _BookingList(
    title: context.l10n.navBookings,
    bookings: AppScope.of(context).openBookings,
    emptyIcon: Icons.calendar_today_outlined,
    emptyText: context.l10n.bookingsEmpty,
  );
}

class RecordsPage extends StatelessWidget {
  const RecordsPage({super.key});

  @override
  Widget build(BuildContext context) => _BookingList(
    title: context.l10n.navRecords,
    bookings: AppScope.of(context).records,
    emptyIcon: Icons.receipt_long_outlined,
    emptyText: context.l10n.recordsEmpty,
  );
}

class _BookingList extends StatelessWidget {
  const _BookingList({
    required this.title,
    required this.bookings,
    required this.emptyIcon,
    required this.emptyText,
  });

  final String title;
  final List<Booking> bookings;
  final IconData emptyIcon;
  final String emptyText;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(title)),
    body: PullToReload(
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(pagePadding),
        children: [
          if (bookings.isEmpty) EmptyMessage(icon: emptyIcon, text: emptyText),
          for (final booking in bookings)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: BookingCard(booking: booking),
            ),
        ],
      ),
    ),
  );
}

class BookingCard extends StatelessWidget {
  const BookingCard({required this.booking, super.key});

  final Booking booking;

  @override
  Widget build(BuildContext context) => Card(
    child: InkWell(
      onTap: () => Navigator.push(
        context,
        MaterialPageRoute<void>(
          builder: (_) => BookingPage(bookingId: booking.id),
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    context.date(booking.start),
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                StatusBadge(booking.status),
              ],
            ),
            Text(
              context.join([
                context.time(booking.start),
                context.text(booking.branch.name),
              ]),
            ),
            const SizedBox(height: 8),
            Text(
              context.join(booking.services.map((s) => context.text(s.name))),
              style: TextStyle(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

/// One booking: its progress, extra work to approve, the price and the rating.
class BookingPage extends StatelessWidget {
  const BookingPage({required this.bookingId, super.key});

  final String bookingId;

  Future<void> _reschedule(BuildContext context, Booking booking) async {
    final start = await Navigator.push(
      context,
      MaterialPageRoute<DateTime>(builder: (_) => _ReschedulePage(booking)),
    );
    if (start == null || !context.mounted) return;
    final state = AppScope.read(context);
    await attempt(context, () => state.reschedule(booking, start));
  }

  Future<void> _cancel(BuildContext context, Booking booking) async {
    final l10n = context.l10n;
    final confirmed = await confirmDestructive(
      context,
      title: l10n.cancelQuestion,
      body: l10n.cancelBody,
      action: l10n.cancelBooking,
    );
    if (!confirmed || !context.mounted) return;
    final state = AppScope.read(context);
    await attempt(context, () => state.cancel(booking));
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final state = AppScope.of(context);
    final booking = state.bookingById(bookingId);
    if (booking == null) return Scaffold(appBar: AppBar());

    return Scaffold(
      appBar: AppBar(title: Text(l10n.bookingNumber('${booking.number}'))),
      body: PullToReload(
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(pagePadding),
          children: [
            Text(
              context.date(booking.start),
              style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700),
            ),
            Text(
              context.join([
                context.time(booking.start),
                context.text(booking.branch.name),
              ]),
              style: const TextStyle(fontSize: 16),
            ),
            const SizedBox(height: 20),
            for (final item in booking.pending) ...[
              _DecisionCard(booking, item, key: ValueKey(item.id)),
              const SizedBox(height: 20),
            ],
            if (booking.inspection case final inspection?
                when inspection.confirmedAt == null &&
                    booking.status.isOpen) ...[
              InspectionCard(booking, inspection),
              const SizedBox(height: 20),
            ],
            if (booking.canRate) ...[
              _RatingCard(booking),
              const SizedBox(height: 20),
            ],
            if (!_StatusTimeline.has(booking.status))
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: StatusBadge(booking.status),
              )
            else
              _StatusTimeline(booking.status),
            const SizedBox(height: 20),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    VehicleSummary(booking.vehicle),
                    const Divider(height: 32),
                    if (booking.items.isEmpty)
                      Text(
                        context.join(
                          booking.services.map((s) => context.text(s.name)),
                        ),
                      ),
                    for (final item in booking.items)
                      if (item.approval != Approval.pending) WorkItemLine(item),
                    if (booking.offer case final offer? when offer.discount > 0)
                      PriceLine(
                        label: context.text(offer.title),
                        amount: -offer.discount,
                      ),
                    const SizedBox(height: 4),
                    PriceLine(
                      label: booking.status == BookingStatus.delivered
                          ? l10n.total
                          : l10n.estimatedTotal,
                      amount: booking.total,
                      strong: true,
                    ),
                  ],
                ),
              ),
            ),
            if (booking.photos.isNotEmpty) ...[
              SectionTitle(l10n.photos),
              WorkPhotos(booking, booking.photos),
            ],
            if (booking.inspection case final inspection?
                when inspection.confirmedAt != null ||
                    !booking.status.isOpen) ...[
              const SizedBox(height: 20),
              InspectionCard(booking, inspection),
            ],
            if (booking.hasDeclinedWork) ...[
              const SizedBox(height: 20),
              FilledButton(
                onPressed: () => openBooking(context, vehicle: booking.vehicle),
                child: Text(l10n.bookNow),
              ),
            ],
            if (booking.invoiceId case final invoiceId?) ...[
              const SizedBox(height: 20),
              OutlinedButton.icon(
                onPressed: () => Navigator.push(
                  context,
                  MaterialPageRoute<void>(
                    builder: (_) => InvoicePage(invoiceId),
                  ),
                ),
                icon: const Icon(Icons.receipt_long_outlined),
                label: Text(l10n.showInvoice),
              ),
            ],
            if (booking.canChange) ...[
              const SizedBox(height: 20),
              OutlinedButton(
                onPressed: () => _reschedule(context, booking),
                child: Text(l10n.reschedule),
              ),
              const SizedBox(height: 8),
              TextButton(
                style: TextButton.styleFrom(
                  foregroundColor: Theme.of(context).colorScheme.error,
                ),
                onPressed: () => _cancel(context, booking),
                child: Text(l10n.cancelBooking),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Work found during the visit. Nothing is done until the customer agrees.
class _DecisionCard extends StatefulWidget {
  const _DecisionCard(this.booking, this.item, {super.key});

  final Booking booking;
  final WorkItem item;

  @override
  State<_DecisionCard> createState() => _DecisionCardState();
}

class _DecisionCardState extends State<_DecisionCard> {
  var _busy = false;

  Future<void> _decide(bool approve) async {
    final state = AppScope.read(context);
    setState(() => _busy = true);
    await attempt(
      context,
      () => state.decide(widget.booking, widget.item, approve: approve),
    );
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final item = widget.item;
    return Card(
      color: attentionColor,
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              l10n.extraWorkTitle,
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            WorkItemLine(item),
            if (item.reason.isNotEmpty) Text(item.reason),
            WorkPhotos(widget.booking, item.photos),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: FilledButton(
                    onPressed: _busy ? null : () => _decide(true),
                    child: Text(l10n.approve),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: OutlinedButton(
                    onPressed: _busy ? null : () => _decide(false),
                    child: Text(l10n.reject),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// A line of the work or of an invoice. A refused one is crossed out.
class WorkItemLine extends StatelessWidget {
  const WorkItemLine(this.item, {super.key});

  final WorkItem item;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final quiet = Theme.of(context).colorScheme.onSurfaceVariant;
    final name = context.text(item.name);
    final refused = item.approval == Approval.rejected;
    final note = switch (item) {
      WorkItem(approval: Approval.rejected) => l10n.extraRejected,
      WorkItem(:final warrantyEndsOn?) => l10n.warrantyValid(
        context.fullDate(warrantyEndsOn),
      ),
      _ => null,
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        DefaultTextStyle.merge(
          style: refused
              ? TextStyle(color: quiet, decoration: TextDecoration.lineThrough)
              : const TextStyle(),
          child: PriceLine(
            label: item.quantity == 1
                ? name
                : l10n.quantity(name, '${item.quantity}'),
            amount: item.total,
          ),
        ),
        if (note != null)
          Text(note, style: TextStyle(fontSize: 13, color: quiet)),
      ],
    );
  }
}

/// Stars and a comment, once the car is back.
class _RatingCard extends StatefulWidget {
  const _RatingCard(this.booking);

  final Booking booking;

  @override
  State<_RatingCard> createState() => _RatingCardState();
}

class _RatingCardState extends State<_RatingCard> {
  final _comment = TextEditingController();
  var _stars = 0;
  var _busy = false;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final state = AppScope.read(context);
    final messenger = ScaffoldMessenger.of(context);
    final done = context.l10n.rateDone;
    setState(() => _busy = true);
    final sent = await attempt(
      context,
      () => state.rate(widget.booking, _stars, _comment.text.trim()),
    );
    if (sent) messenger.showSnackBar(SnackBar(content: Text(done)));
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              l10n.rateTitle,
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
            ),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                for (var star = 1; star <= 5; star++)
                  IconButton(
                    iconSize: 38,
                    tooltip: l10n.rateStars('$star'),
                    color: const Color(0xFFB36B00),
                    onPressed: () => setState(() => _stars = star),
                    icon: Icon(star <= _stars ? Icons.star : Icons.star_border),
                  ),
              ],
            ),
            if (_stars > 0) ...[
              TextField(
                controller: _comment,
                maxLines: 3,
                maxLength: 1000,
                decoration: InputDecoration(
                  labelText: l10n.rateComment,
                  counterText: '',
                ),
              ),
              const SizedBox(height: 12),
              FilledButton(
                onPressed: _busy ? null : _send,
                child: Text(l10n.rateSend),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _StatusTimeline extends StatelessWidget {
  const _StatusTimeline(this.status);

  final BookingStatus status;

  /// A cancelled or missed booking has no timeline.
  static bool has(BookingStatus status) =>
      status != BookingStatus.cancelled && status != BookingStatus.noShow;

  static const _stages = [
    BookingStatus.confirmed,
    BookingStatus.received,
    BookingStatus.inProgress,
    BookingStatus.ready,
    BookingStatus.delivered,
  ];

  @override
  Widget build(BuildContext context) {
    // Waiting for approval happens in the middle of the service stage.
    final current = _stages.indexOf(
      status == BookingStatus.awaitingApproval
          ? BookingStatus.inProgress
          : status,
    );
    final colors = Theme.of(context).colorScheme;
    return Column(
      children: [
        for (final (index, stage) in _stages.indexed)
          Row(
            children: [
              Column(
                children: [
                  Container(
                    width: 2,
                    height: 12,
                    color: index == 0
                        ? Colors.transparent
                        : index <= current
                        ? colors.primary
                        : colors.outlineVariant,
                  ),
                  Icon(
                    index < current ||
                            stage == BookingStatus.delivered && index == current
                        ? Icons.check_circle
                        : index == current
                        ? Icons.radio_button_checked
                        : Icons.radio_button_unchecked,
                    color: index <= current
                        ? colors.primary
                        : colors.outlineVariant,
                  ),
                  Container(
                    width: 2,
                    height: 12,
                    color: index == _stages.length - 1
                        ? Colors.transparent
                        : index < current
                        ? colors.primary
                        : colors.outlineVariant,
                  ),
                ],
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Text(
                  context.bookingStatus(index == current ? status : stage),
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: index == current
                        ? FontWeight.w700
                        : FontWeight.w400,
                    color: index <= current
                        ? colors.onSurface
                        : colors.onSurfaceVariant,
                  ),
                ),
              ),
            ],
          ),
      ],
    );
  }
}

class _ReschedulePage extends StatefulWidget {
  const _ReschedulePage(this.booking);

  final Booking booking;

  @override
  State<_ReschedulePage> createState() => _ReschedulePageState();
}

class _ReschedulePageState extends State<_ReschedulePage> {
  DateTime? _start;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(context.l10n.reschedule)),
    body: ListView(
      padding: const EdgeInsets.all(pagePadding),
      children: [
        SlotPicker(
          branch: widget.booking.branch,
          services: widget.booking.services,
          selected: _start,
          onSelected: (start) => setState(() => _start = start),
        ),
      ],
    ),
    bottomNavigationBar: SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(pagePadding, 8, pagePadding, 16),
        child: FilledButton(
          onPressed: _start == null
              ? null
              : () => Navigator.pop(context, _start),
          child: Text(context.l10n.confirm),
        ),
      ),
    ),
  );
}

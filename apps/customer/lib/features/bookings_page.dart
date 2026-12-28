import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/models.dart';
import '../data/repository.dart';
import '../format.dart';
import '../widgets/common.dart';
import 'cars_page.dart';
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
    body: ListView(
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

/// One booking: its progress, any extra work to approve, and the price.
class BookingPage extends StatelessWidget {
  const BookingPage({required this.bookingId, super.key});

  final String bookingId;

  Future<void> _guard(
    BuildContext context,
    Future<void> Function() action,
  ) async {
    final l10n = context.l10n;
    try {
      await action();
    } on SlotUnavailableException {
      if (context.mounted) showMessage(context, l10n.slotTaken);
    } catch (error) {
      debugPrint('Booking action failed: $error');
      if (context.mounted) showMessage(context, l10n.actionError);
    }
  }

  Future<void> _reschedule(BuildContext context, Booking booking) async {
    final start = await Navigator.push(
      context,
      MaterialPageRoute<DateTime>(builder: (_) => _ReschedulePage(booking)),
    );
    if (start == null || !context.mounted) return;
    final state = AppScope.read(context);
    await _guard(context, () => state.reschedule(booking, start));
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
    await _guard(context, () => state.cancel(booking));
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final state = AppScope.of(context);
    final booking = state.bookingById(bookingId);
    if (booking == null) return Scaffold(appBar: AppBar());
    final extraWork = booking.extraWork;

    return Scaffold(
      appBar: AppBar(title: Text(l10n.bookingNumber(booking.id))),
      body: ListView(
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
          if (extraWork != null) ...[
            _ExtraWorkCard(
              extraWork: extraWork,
              onDecide: (approve) => _guard(
                context,
                () => state.decideExtraWork(booking, approve: approve),
              ),
            ),
            const SizedBox(height: 20),
          ],
          if (booking.status == BookingStatus.cancelled)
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
                  Text(
                    context.join(
                      booking.services.map((s) => context.text(s.name)),
                    ),
                  ),
                  const SizedBox(height: 4),
                  if (extraWork?.state == ApprovalState.approved) ...[
                    PriceLine(
                      label: l10n.ourServices,
                      amount: booking.basePrice,
                    ),
                    PriceLine(
                      label: context.text(extraWork!.name),
                      amount: extraWork.price,
                    ),
                  ],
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
          if (booking.status.canChange) ...[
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
    );
  }
}

class _ExtraWorkCard extends StatelessWidget {
  const _ExtraWorkCard({required this.extraWork, required this.onDecide});

  final ExtraWork extraWork;
  final ValueChanged<bool> onDecide;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return Card(
      color: const Color(0xFFFFF1DA),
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
            PriceLine(
              label: context.text(extraWork.name),
              amount: extraWork.price,
            ),
            Text(context.text(extraWork.reason)),
            const SizedBox(height: 14),
            switch (extraWork.state) {
              ApprovalState.pending => Row(
                children: [
                  Expanded(
                    child: FilledButton(
                      onPressed: () => onDecide(true),
                      child: Text(l10n.approve),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () => onDecide(false),
                      child: Text(l10n.reject),
                    ),
                  ),
                ],
              ),
              ApprovalState.approved => Text(
                l10n.extraApproved,
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              ApprovalState.rejected => Text(
                l10n.extraRejected,
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
            },
          ],
        ),
      ),
    );
  }
}

class _StatusTimeline extends StatelessWidget {
  const _StatusTimeline(this.status);

  final BookingStatus status;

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
              Text(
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

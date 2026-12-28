import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/models.dart';
import '../data/repository.dart';
import '../format.dart';
import '../widgets/common.dart';
import 'bookings_page.dart';
import 'cars_page.dart';
import 'slot_picker.dart';

enum _Step { car, services, branch, time, review }

/// Books a visit in five short steps.
class BookingFlow extends StatefulWidget {
  const BookingFlow({this.initialService, super.key});

  final CarService? initialService;

  @override
  State<BookingFlow> createState() => _BookingFlowState();
}

class _BookingFlowState extends State<BookingFlow> {
  var _step = _Step.car;
  Vehicle? _vehicle;
  late final Set<String> _serviceIds = {?widget.initialService?.id};
  Branch? _branch;
  DateTime? _start;
  var _busy = false;

  /// Changes when the slots must be fetched again.
  var _slotsVersion = 0;

  @override
  void initState() {
    super.initState();
    final vehicles = AppScope.read(context).vehicles;
    if (vehicles.length == 1) _vehicle = vehicles.single;
  }

  List<CarService> _services(AppState state) =>
      state.services.where((s) => _serviceIds.contains(s.id)).toList();

  bool get _canContinue => switch (_step) {
    _Step.car => _vehicle != null,
    _Step.services => _serviceIds.isNotEmpty,
    _Step.branch => _branch != null,
    _Step.time => _start != null,
    _Step.review => true,
  };

  void _back() {
    if (_step == _Step.car) {
      Navigator.pop(context);
    } else {
      setState(() => _step = _Step.values[_step.index - 1]);
    }
  }

  Future<void> _continue() async {
    if (_step != _Step.review) {
      setState(() => _step = _Step.values[_step.index + 1]);
      return;
    }
    final state = AppScope.read(context);
    final l10n = context.l10n;
    setState(() => _busy = true);
    try {
      final booking = await state.book(
        vehicle: _vehicle!,
        services: _services(state),
        branch: _branch!,
        start: _start!,
      );
      if (!mounted) return;
      showMessage(context, l10n.bookingDone);
      Navigator.pushReplacement(
        context,
        MaterialPageRoute<void>(
          builder: (_) => BookingPage(bookingId: booking.id),
        ),
      );
    } on SlotUnavailableException {
      if (!mounted) return;
      showMessage(context, l10n.slotTaken);
      setState(() {
        _busy = false;
        _start = null;
        _slotsVersion++;
        _step = _Step.time;
      });
    } catch (error) {
      debugPrint('Booking failed: $error');
      if (!mounted) return;
      showMessage(context, l10n.actionError);
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final title = switch (_step) {
      _Step.car => l10n.stepCar,
      _Step.services => l10n.stepServices,
      _Step.branch => l10n.stepBranch,
      _Step.time => l10n.stepTime,
      _Step.review => l10n.stepReview,
    };
    return PopScope(
      canPop: _step == _Step.car,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _back();
      },
      child: Scaffold(
        appBar: AppBar(
          leading: BackButton(onPressed: _back),
          title: Text(title),
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(4),
            child: LinearProgressIndicator(
              value: (_step.index + 1) / _Step.values.length,
              semanticsLabel: l10n.stepOf(
                '${_step.index + 1}',
                '${_Step.values.length}',
              ),
            ),
          ),
        ),
        body: ListView(
          key: ValueKey(_step),
          padding: const EdgeInsets.all(pagePadding),
          children: [_buildStep(context)],
        ),
        bottomNavigationBar: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(pagePadding, 8, pagePadding, 16),
            child: FilledButton(
              onPressed: _canContinue && !_busy ? _continue : null,
              child: Text(
                _step == _Step.review ? l10n.confirmBooking : l10n.next,
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildStep(BuildContext context) {
    final state = AppScope.of(context);
    return switch (_step) {
      _Step.car => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 12,
        children: [
          for (final vehicle in state.vehicles)
            ChoiceCard(
              selected: _vehicle?.id == vehicle.id,
              onTap: () => setState(() => _vehicle = vehicle),
              child: VehicleSummary(vehicle),
            ),
          OutlinedButton.icon(
            onPressed: () async {
              final added = await openAddCar(context);
              if (added != null && mounted) setState(() => _vehicle = added);
            },
            icon: const Icon(Icons.add),
            label: Text(context.l10n.addCar),
          ),
        ],
      ),
      _Step.services => ServiceList(
        services: state.services,
        selectedIds: _serviceIds,
        onTap: (service) => setState(() {
          if (!_serviceIds.remove(service.id)) _serviceIds.add(service.id);
        }),
      ),
      _Step.branch => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 12,
        children: [
          for (final branch in state.branches)
            ChoiceCard(
              selected: _branch?.id == branch.id,
              onTap: () => setState(() {
                if (_branch?.id != branch.id) _start = null;
                _branch = branch;
              }),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.text(branch.name),
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Text(context.text(branch.address)),
                ],
              ),
            ),
        ],
      ),
      _Step.time => SlotPicker(
        key: ValueKey(_slotsVersion),
        branch: _branch!,
        selected: _start,
        onSelected: (start) => setState(() => _start = start),
      ),
      _Step.review => _buildReview(context, _services(state)),
    };
  }

  Widget _buildReview(BuildContext context, List<CarService> services) {
    final l10n = context.l10n;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.date(_start!),
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                Text(
                  context.join([
                    context.time(_start!),
                    context.text(_branch!.name),
                  ]),
                  style: const TextStyle(fontSize: 16),
                ),
                const Divider(height: 32),
                VehicleSummary(_vehicle!),
                const Divider(height: 32),
                for (final service in services)
                  PriceLine(
                    label: context.text(service.name),
                    amount: service.price,
                  ),
                const SizedBox(height: 8),
                PriceLine(
                  label: l10n.estimatedTotal,
                  amount: services.fold(0, (sum, s) => sum + s.price),
                  strong: true,
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),
        Text(l10n.priceNote),
      ],
    );
  }
}

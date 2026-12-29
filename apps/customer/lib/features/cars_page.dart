import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/models.dart';
import '../format.dart';
import '../widgets/common.dart';
import 'home_news.dart';
import 'invoices_page.dart';

/// Opens the add-car form. Returns the new car, or null if the customer left.
Future<Vehicle?> openAddCar(BuildContext context) => Navigator.push(
  context,
  MaterialPageRoute<Vehicle>(builder: (_) => const AddCarPage()),
);

class VehicleSummary extends StatelessWidget {
  const VehicleSummary(this.vehicle, {super.key});

  final Vehicle vehicle;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Icon(
        Icons.directions_car,
        size: 32,
        color: Theme.of(context).colorScheme.primary,
      ),
      const SizedBox(width: 14),
      Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              vehicle.title,
              style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
            ),
            Text(
              context.join([
                vehicle.plate,
                context.l10n.odometer(context.number(vehicle.odometerKm)),
              ]),
            ),
          ],
        ),
      ),
    ],
  );
}

class CarsPage extends StatelessWidget {
  const CarsPage({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(context.l10n.myCars)),
    body: ListView(
      padding: const EdgeInsets.all(pagePadding),
      children: [
        for (final vehicle in AppScope.of(context).vehicles)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Card(
              child: InkWell(
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute<void>(builder: (_) => CarPage(vehicle)),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: VehicleSummary(vehicle),
                ),
              ),
            ),
          ),
        OutlinedButton.icon(
          onPressed: () => openAddCar(context),
          icon: const Icon(Icons.add),
          label: Text(context.l10n.addCar),
        ),
      ],
    ),
  );
}

class AddCarPage extends StatefulWidget {
  const AddCarPage({super.key});

  @override
  State<AddCarPage> createState() => _AddCarPageState();
}

class _AddCarPageState extends State<AddCarPage> {
  final _form = GlobalKey<FormState>();
  final _year = TextEditingController();
  final _plate = TextEditingController();
  final _chassis = TextEditingController();
  final _engine = TextEditingController();
  final _odometer = TextEditingController();
  CarModel? _model;
  var _busy = false;

  @override
  void dispose() {
    _year.dispose();
    _plate.dispose();
    _chassis.dispose();
    _engine.dispose();
    _odometer.dispose();
    super.dispose();
  }

  static int? _parse(String? text) =>
      int.tryParse(westernDigits((text ?? '').trim()));

  static String _compact(String? text) =>
      westernDigits(text ?? '').replaceAll(RegExp(r'[\s-]'), '').toUpperCase();

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    final state = AppScope.read(context);
    setState(() => _busy = true);
    await attempt(context, () async {
      final vehicle = await state.addVehicle(
        NewVehicle(
          model: _model!,
          year: _parse(_year.text)!,
          plate: _plate.text.trim(),
          chassisNumber: _compact(_chassis.text),
          engineNumber: _compact(_engine.text),
          odometerKm: _parse(_odometer.text)!,
        ),
      );
      if (mounted) Navigator.pop(context, vehicle);
    });
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(context.l10n.addCar)),
    body: LoadedBuilder(
      load: AppScope.read(context).repository.carModels,
      builder: (context, models, _) => _buildForm(context, models),
    ),
  );

  Widget _buildForm(BuildContext context, List<CarModel> models) {
    final l10n = context.l10n;
    return Form(
      key: _form,
      child: ListView(
        padding: const EdgeInsets.all(pagePadding),
        children: [
          DropdownButtonFormField<CarModel>(
            key: const Key('model'),
            isExpanded: true,
            decoration: InputDecoration(labelText: l10n.carModel),
            items: [
              for (final model in models)
                DropdownMenuItem(value: model, child: Text(model.name)),
            ],
            onChanged: (model) => _model = model,
            validator: (model) => model == null ? l10n.fieldRequired : null,
          ),
          const SizedBox(height: 14),
          TextFormField(
            key: const Key('year'),
            controller: _year,
            keyboardType: TextInputType.number,
            decoration: InputDecoration(labelText: l10n.carYear),
            validator: (text) {
              final year = _parse(text);
              final valid =
                  year != null &&
                  year >= 1970 &&
                  year <= DateTime.now().year + 1;
              return valid ? null : l10n.yearError;
            },
          ),
          const SizedBox(height: 14),
          TextFormField(
            key: const Key('plate'),
            controller: _plate,
            decoration: InputDecoration(labelText: l10n.carPlate),
            validator: (text) =>
                (text ?? '').trim().isEmpty ? l10n.fieldRequired : null,
          ),
          const SizedBox(height: 14),
          TextFormField(
            key: const Key('chassis'),
            controller: _chassis,
            textDirection: TextDirection.ltr,
            textCapitalization: TextCapitalization.characters,
            decoration: InputDecoration(
              labelText: l10n.chassisNumber,
              helperText: l10n.chassisHelp,
            ),
            validator: (text) =>
                RegExp(r'^[A-Z0-9]{6,17}$').hasMatch(_compact(text))
                ? null
                : l10n.chassisError,
          ),
          const SizedBox(height: 14),
          TextFormField(
            key: const Key('engine'),
            controller: _engine,
            textDirection: TextDirection.ltr,
            textCapitalization: TextCapitalization.characters,
            decoration: InputDecoration(labelText: l10n.engineNumber),
            validator: (text) =>
                RegExp(r'^[A-Z0-9]{4,25}$').hasMatch(_compact(text))
                ? null
                : l10n.engineError,
          ),
          const SizedBox(height: 14),
          TextFormField(
            key: const Key('odometer'),
            controller: _odometer,
            keyboardType: TextInputType.number,
            decoration: InputDecoration(labelText: l10n.carOdometer),
            validator: (text) =>
                (_parse(text) ?? -1) >= 0 ? null : l10n.numberError,
          ),
          const SizedBox(height: 24),
          FilledButton(onPressed: _busy ? null : _save, child: Text(l10n.save)),
        ],
      ),
    );
  }
}

/// A car's numbers, what it needs next, and everything done to it.
class CarPage extends StatelessWidget {
  const CarPage(this.vehicle, {super.key});

  final Vehicle vehicle;

  Future<void> _remove(BuildContext context) async {
    final l10n = context.l10n;
    final state = AppScope.read(context);
    final confirmed = await confirmDestructive(
      context,
      title: l10n.removeCarQuestion,
      body: l10n.removeCarBody,
      action: l10n.removeCar,
    );
    if (!confirmed || !context.mounted) return;
    final removed = await attempt(context, () => state.removeVehicle(vehicle));
    if (removed && context.mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final state = AppScope.of(context);
    // As it is now: its dates and recalls can change while this is open.
    final vehicle = state.vehicleById(this.vehicle.id) ?? this.vehicle;
    return Scaffold(
      appBar: AppBar(title: Text(vehicle.title)),
      body: LoadedBuilder(
        load: () => state.repository.history(vehicle),
        builder: (context, history, _) => ListView(
          padding: const EdgeInsets.all(pagePadding),
          children: [
            for (final recall in vehicle.recalls) ...[
              RecallCard(vehicle, recall),
              const SizedBox(height: 16),
            ],
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    VehicleSummary(vehicle),
                    const Divider(height: 28),
                    _NumberLine(l10n.chassisNumber, vehicle.chassisNumber),
                    if (vehicle.engineNumber case final number?)
                      _NumberLine(l10n.engineNumber, number),
                    const SizedBox(height: 10),
                    Tag(
                      vehicle.verified ? l10n.carVerified : l10n.carNotVerified,
                      color: vehicle.verified ? Tag.good : Tag.info,
                    ),
                  ],
                ),
              ),
            ),
            if (vehicle.due.isNotEmpty) ...[
              SectionTitle(l10n.nextServices),
              for (final due in vehicle.due)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 5),
                  child: Row(
                    children: [
                      Expanded(child: Text(context.due(due))),
                      if (due.soon) Tag(l10n.dueSoon, color: Tag.warning),
                    ],
                  ),
                ),
            ],
            if (state.features.contains(Feature.documents)) ...[
              SectionTitle(l10n.documents),
              Text(l10n.documentsNote),
              _DateLine(
                l10n.licenceEnds,
                vehicle.licenceEndsOn,
                (day) => state.setDocuments(
                  vehicle,
                  licenceEndsOn: day,
                  insuranceEndsOn: vehicle.insuranceEndsOn,
                ),
              ),
              _DateLine(
                l10n.insuranceEnds,
                vehicle.insuranceEndsOn,
                (day) => state.setDocuments(
                  vehicle,
                  licenceEndsOn: vehicle.licenceEndsOn,
                  insuranceEndsOn: day,
                ),
              ),
            ],
            if (history.warranties.isNotEmpty) ...[
              SectionTitle(l10n.warranties),
              for (final warranty in history.warranties)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 5),
                  child: Row(
                    children: [
                      Expanded(child: Text(context.text(warranty.name))),
                      Tag(
                        warranty.valid
                            ? l10n.warrantyValid(
                                context.fullDate(warranty.endsOn),
                              )
                            : l10n.warrantyEnded(
                                context.fullDate(warranty.endsOn),
                              ),
                        color: warranty.valid ? Tag.good : Tag.quiet,
                      ),
                    ],
                  ),
                ),
            ],
            SectionTitle(l10n.history),
            if (history.visits.isEmpty) Text(l10n.historyEmpty),
            for (final visit in history.visits) _VisitCard(visit),
            const SizedBox(height: 20),
            TextButton(
              style: TextButton.styleFrom(
                foregroundColor: Theme.of(context).colorScheme.error,
              ),
              onPressed: () => _remove(context),
              child: Text(l10n.removeCar),
            ),
          ],
        ),
      ),
    );
  }
}

/// A date that the customer can set, change and remove.
class _DateLine extends StatelessWidget {
  const _DateLine(this.label, this.day, this.save);

  final String label;
  final DateTime? day;
  final Future<void> Function(DateTime? day) save;

  Future<void> _pick(BuildContext context) async {
    final today = DateUtils.dateOnly(DateTime.now());
    final first = DateTime(today.year - 1);
    final last = DateTime(today.year + 10, 12, 31);
    final known = day;
    final picked = await showDatePicker(
      context: context,
      firstDate: first,
      lastDate: last,
      initialDate: known == null || known.isBefore(first) || known.isAfter(last)
          ? today
          : known,
    );
    if (picked != null && context.mounted) {
      await attempt(context, () => save(picked));
    }
  }

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(child: Text(label)),
      TextButton(
        onPressed: () => _pick(context),
        child: Text(
          day == null ? context.l10n.addDate : context.fullDate(day!),
        ),
      ),
      if (day != null)
        IconButton(
          tooltip: context.l10n.clearDate,
          onPressed: () => attempt(context, () => save(null)),
          icon: const Icon(Icons.close, size: 20),
        ),
    ],
  );
}

class _NumberLine extends StatelessWidget {
  const _NumberLine(this.label, this.number);

  final String label;
  final String number;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 3),
    child: Row(
      children: [
        Expanded(child: Text(label)),
        SelectableText(
          number,
          textDirection: TextDirection.ltr,
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
      ],
    ),
  );
}

class _VisitCard extends StatelessWidget {
  const _VisitCard(this.visit);

  final PastVisit visit;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final invoiceId = visit.invoiceId;
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: InkWell(
        onTap: invoiceId == null
            ? null
            : () => Navigator.push(
                context,
                MaterialPageRoute<void>(builder: (_) => InvoicePage(invoiceId)),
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
                      context.fullDate(visit.day),
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  if (visit.total case final total?) Text(context.money(total)),
                ],
              ),
              Text(context.join(visit.work.map(context.text))),
              Text(
                context.join([
                  context.text(visit.branch),
                  l10n.odometer(context.number(visit.odometerKm)),
                  if (visit.engineNumber case final number?)
                    l10n.engineIs(number),
                ]),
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
}

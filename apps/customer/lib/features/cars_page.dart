import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/models.dart';
import '../format.dart';
import '../widgets/common.dart';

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
              '${vehicle.model} ${vehicle.year}',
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
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: VehicleSummary(vehicle),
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
  final _model = TextEditingController();
  final _year = TextEditingController();
  final _plate = TextEditingController();
  final _odometer = TextEditingController();
  var _busy = false;

  @override
  void dispose() {
    _model.dispose();
    _year.dispose();
    _plate.dispose();
    _odometer.dispose();
    super.dispose();
  }

  static int? _parse(String? text) =>
      int.tryParse(westernDigits((text ?? '').trim()));

  String? _required(String? text) =>
      (text ?? '').trim().isEmpty ? context.l10n.fieldRequired : null;

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    final failed = context.l10n.actionError;
    setState(() => _busy = true);
    try {
      final vehicle = await AppScope.read(context).addVehicle(
        model: _model.text.trim(),
        year: _parse(_year.text)!,
        plate: _plate.text.trim(),
        odometerKm: _parse(_odometer.text)!,
      );
      if (mounted) Navigator.pop(context, vehicle);
    } catch (error) {
      debugPrint('Adding a car failed: $error');
      if (!mounted) return;
      showMessage(context, failed);
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return Scaffold(
      appBar: AppBar(title: Text(l10n.addCar)),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.all(pagePadding),
          children: [
            TextFormField(
              controller: _model,
              decoration: InputDecoration(labelText: l10n.carModel),
              validator: _required,
            ),
            const SizedBox(height: 14),
            TextFormField(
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
              controller: _plate,
              decoration: InputDecoration(labelText: l10n.carPlate),
              validator: _required,
            ),
            const SizedBox(height: 14),
            TextFormField(
              controller: _odometer,
              keyboardType: TextInputType.number,
              decoration: InputDecoration(labelText: l10n.carOdometer),
              validator: (text) =>
                  (_parse(text) ?? -1) >= 0 ? null : l10n.numberError,
            ),
            const SizedBox(height: 24),
            FilledButton(
              onPressed: _busy ? null : _save,
              child: Text(l10n.save),
            ),
          ],
        ),
      ),
    );
  }
}

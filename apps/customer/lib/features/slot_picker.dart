import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../brand/brand_theme.dart';
import '../data/models.dart';
import '../format.dart';

/// Two weeks of days, and the free times of the chosen day.
class SlotPicker extends StatefulWidget {
  const SlotPicker({
    required this.branch,
    required this.services,
    required this.selected,
    required this.onSelected,
    super.key,
  });

  final Branch branch;

  /// A longer job has fewer free times.
  final List<CarService> services;
  final DateTime? selected;
  final ValueChanged<DateTime> onSelected;

  @override
  State<SlotPicker> createState() => _SlotPickerState();
}

class _SlotPickerState extends State<SlotPicker> {
  late final List<DateTime> _days;
  late DateTime _day;
  late Future<List<TimeSlot>> _slots;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _days = [
      for (var i = 1; i <= 14; i++) DateTime(now.year, now.month, now.day + i),
    ];
    final selected = widget.selected;
    _day = _days.firstWhere(
      (d) => selected != null && DateUtils.isSameDay(d, selected),
      orElse: () => _days.first,
    );
    _load();
  }

  void _load() =>
      _slots = AppScope.read(context).repository
          .slots(widget.branch, widget.services, _day);

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final colors = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SizedBox(
          height: 76,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: _days.length,
            separatorBuilder: (_, _) => const SizedBox(width: 8),
            itemBuilder: (context, index) {
              final day = _days[index];
              final selected = day == _day;
              final ink = selected ? colors.onPrimary : colors.onSurface;
              return Semantics(
                selected: selected,
                button: true,
                label: context.date(day),
                excludeSemantics: true,
                child: Material(
                  color: selected ? colors.primary : colors.surfaceContainer,
                  borderRadius: BorderRadius.circular(
                    context.brand.radius * 0.7,
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: () => setState(() {
                      _day = day;
                      _load();
                    }),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(minWidth: 68),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              context.weekday(day),
                              style: TextStyle(fontSize: 13, color: ink),
                            ),
                            Text(
                              '${day.day}',
                              style: TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.w700,
                                color: ink,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(height: 20),
        Text(
          context.date(_day),
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 12),
        FutureBuilder(
          future: _slots,
          builder: (context, snapshot) {
            if (snapshot.hasError) {
              return Column(
                children: [
                  Text(l10n.loadError),
                  TextButton(
                    onPressed: () => setState(_load),
                    child: Text(l10n.retry),
                  ),
                ],
              );
            }
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            final slots = snapshot.requireData;
            if (slots.isEmpty) return Text(l10n.branchClosed);
            return GridView(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 3,
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                mainAxisExtent: 52,
              ),
              children: [for (final slot in slots) _slotButton(context, slot)],
            );
          },
        ),
      ],
    );
  }

  Widget _slotButton(BuildContext context, TimeSlot slot) {
    final colors = Theme.of(context).colorScheme;
    final selected = widget.selected == slot.start;
    final time = context.time(slot.start);
    return Semantics(
      selected: selected,
      child: OutlinedButton(
        style: OutlinedButton.styleFrom(
          padding: EdgeInsets.zero,
          backgroundColor: selected ? colors.primary : null,
          foregroundColor: selected ? colors.onPrimary : colors.onSurface,
          textStyle: TextStyle(
            fontFamily: context.brand.font,
            fontSize: 15,
            fontWeight: FontWeight.w500,
          ),
        ),
        onPressed: slot.available ? () => widget.onSelected(slot.start) : null,
        child: Text(slot.available ? time : '$time ${context.l10n.slotFull}'),
      ),
    );
  }
}

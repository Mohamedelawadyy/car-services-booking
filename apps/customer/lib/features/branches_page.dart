import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/models.dart';
import '../format.dart';
import '../widgets/common.dart';

/// From Saturday, the first day of the week in Egypt. 3 January 2026 was one.
final _week = [for (var i = 0; i < 7; i++) DateTime(2026, 1, 3 + i)];

class BranchesPage extends StatelessWidget {
  const BranchesPage({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(context.l10n.branches)),
    body: ListView(
      padding: const EdgeInsets.all(pagePadding),
      children: [
        for (final branch in AppScope.of(context).branches)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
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
                    if (branch.phone case final phone?)
                      Text(phone, textDirection: TextDirection.ltr),
                    const SizedBox(height: 10),
                    for (final day in _week) _HoursLine(branch, day),
                  ],
                ),
              ),
            ),
          ),
      ],
    ),
  );
}

class _HoursLine extends StatelessWidget {
  const _HoursLine(this.branch, this.day);

  final Branch branch;
  final DateTime day;

  @override
  Widget build(BuildContext context) {
    final hours = branch.hoursOn(day.weekday);
    return Row(
      children: [
        Expanded(child: Text(context.weekday(day))),
        Text(
          hours == null
              ? context.l10n.closed
              : context.l10n.hoursRange(
                  context.minuteOfDay(hours.opens),
                  context.minuteOfDay(hours.closes),
                ),
        ),
      ],
    );
  }
}

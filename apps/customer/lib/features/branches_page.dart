import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../format.dart';
import '../widgets/common.dart';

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
                    Text(
                      context.l10n.hours(
                        context.hour(branch.openHour),
                        context.hour(branch.closeHour),
                      ),
                    ),
                    Text(branch.phone, textDirection: TextDirection.ltr),
                  ],
                ),
              ),
            ),
          ),
      ],
    ),
  );
}

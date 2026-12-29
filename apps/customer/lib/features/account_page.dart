import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/models.dart';
import '../format.dart';
import '../widgets/common.dart';
import 'branches_page.dart';
import 'cars_page.dart';
import 'invoices_page.dart';
import 'tickets_page.dart';

class AccountPage extends StatelessWidget {
  const AccountPage({super.key});

  Future<void> _delete(BuildContext context) async {
    final l10n = context.l10n;
    final state = AppScope.read(context);
    final confirmed = await confirmDestructive(
      context,
      title: l10n.deleteQuestion,
      body: l10n.deleteBody,
      action: l10n.deleteAccount,
    );
    if (!confirmed) return;
    if (context.mounted) await attempt(context, state.deleteAccount);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final state = AppScope.of(context);
    final error = Theme.of(context).colorScheme.error;

    void open(Widget page) =>
        Navigator.push(context, MaterialPageRoute<void>(builder: (_) => page));

    return Scaffold(
      appBar: AppBar(title: Text(l10n.navAccount)),
      body: ListView(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  state.customer.name,
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                for (final contact in [
                  state.customer.phone,
                  state.customer.email,
                ].nonNulls)
                  Text(contact, textDirection: TextDirection.ltr),
              ],
            ),
          ),
          ListTile(
            leading: const Icon(Icons.directions_car_outlined),
            title: Text(l10n.myCars),
            onTap: () => open(const CarsPage()),
          ),
          ListTile(
            leading: const Icon(Icons.receipt_long_outlined),
            title: Text(l10n.invoices),
            onTap: () => open(const InvoicesPage()),
          ),
          ListTile(
            leading: const Icon(Icons.chat_outlined),
            title: Text(l10n.complaints),
            onTap: () => open(const TicketsPage()),
          ),
          ListTile(
            leading: const Icon(Icons.location_on_outlined),
            title: Text(l10n.branches),
            onTap: () => open(const BranchesPage()),
          ),
          ListTile(
            leading: const Icon(Icons.language),
            title: Text(l10n.language),
            trailing: Text(l10n.languageOther),
            onTap: () => state.setLocale(
              state.locale.languageCode == 'ar'
                  ? const Locale('en')
                  : const Locale('ar'),
            ),
          ),
          if (state.features.contains(Feature.campaigns))
            SwitchListTile(
              secondary: const Icon(Icons.local_offer_outlined),
              title: Text(l10n.marketingTitle),
              subtitle: Text(l10n.marketingBody),
              value: state.customer.wantsOffers,
              onChanged: (wants) =>
                  attempt(context, () => state.setWantsOffers(wants)),
            ),
          const Divider(),
          ListTile(
            leading: const Icon(Icons.logout),
            title: Text(l10n.logout),
            onTap: state.signOut,
          ),
          ListTile(
            leading: Icon(Icons.delete_outline, color: error),
            title: Text(l10n.deleteAccount, style: TextStyle(color: error)),
            onTap: () => _delete(context),
          ),
        ],
      ),
    );
  }
}

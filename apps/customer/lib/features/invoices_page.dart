import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/models.dart';
import '../format.dart';
import '../widgets/common.dart';
import 'bookings_page.dart';

class InvoicesPage extends StatelessWidget {
  const InvoicesPage({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return Scaffold(
      appBar: AppBar(title: Text(l10n.invoices)),
      body: LoadedBuilder(
        load: AppScope.read(context).repository.invoices,
        builder: (context, invoices, _) => ListView(
          padding: const EdgeInsets.all(pagePadding),
          children: [
            if (invoices.isEmpty)
              EmptyMessage(
                icon: Icons.receipt_long_outlined,
                text: l10n.invoicesEmpty,
              ),
            for (final invoice in invoices)
              Card(
                margin: const EdgeInsets.only(bottom: 12),
                child: ListTile(
                  title: Text(l10n.invoiceNumber(ltr(invoice.number))),
                  subtitle: Text(
                    context.join([
                      context.fullDate(invoice.issuedAt),
                      invoice.plate,
                    ]),
                  ),
                  trailing: Text(
                    context.money(invoice.total),
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute<void>(
                      builder: (_) => InvoicePage(invoice.id),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class InvoicePage extends StatelessWidget {
  const InvoicePage(this.invoiceId, {super.key});

  final String invoiceId;

  @override
  Widget build(BuildContext context) {
    final repository = AppScope.read(context).repository;
    return LoadedBuilder(
      load: () => repository.invoice(invoiceId),
      builder: (context, invoice, _) => Scaffold(
        appBar: AppBar(
          title: Text(context.l10n.invoiceNumber(ltr(invoice.number))),
        ),
        body: ListView(
          padding: const EdgeInsets.all(pagePadding),
          children: [_InvoiceCard(invoice)],
        ),
      ),
    );
  }
}

class _InvoiceCard extends StatelessWidget {
  const _InvoiceCard(this.invoice);

  final Invoice invoice;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final settled = invoice.balance <= 0;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    context.text(invoice.businessName),
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                Tag(
                  settled
                      ? l10n.paid
                      : l10n.leftToPay(context.money(invoice.balance)),
                  color: settled ? Tag.good : Tag.warning,
                ),
              ],
            ),
            Text(
              context.join([
                context.text(invoice.branch),
                context.fullDate(invoice.issuedAt),
              ]),
            ),
            Text(context.join([invoice.car, invoice.plate])),
            if (invoice.taxNumber case final number? when number.isNotEmpty)
              Text(l10n.taxNumber(ltr(number))),
            const Divider(height: 32),
            for (final item in invoice.items) WorkItemLine(item),
            const Divider(height: 32),
            if (invoice.discount > 0)
              PriceLine(label: l10n.discount, amount: -invoice.discount),
            PriceLine(label: l10n.total, amount: invoice.total, strong: true),
            if (invoice.vatRate case final rate?)
              PriceLine(
                label: l10n.vatIncluded(context.number(rate)),
                amount: invoice.vatAmount,
              ),
            if (invoice.credited > 0)
              PriceLine(label: l10n.credited, amount: -invoice.credited),
          ],
        ),
      ),
    );
  }
}

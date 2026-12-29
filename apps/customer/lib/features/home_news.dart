import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/models.dart';
import '../format.dart';
import '../widgets/common.dart';
import 'booking_flow.dart';

/// Cars that must come back for a repair, then the offers. Empty most days.
class HomeNews extends StatelessWidget {
  const HomeNews({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final state = AppScope.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final vehicle in state.vehicles)
          for (final recall in vehicle.recalls)
            Padding(
              padding: const EdgeInsets.only(top: 16),
              child: RecallCard(vehicle, recall),
            ),
        if (state.offers.isNotEmpty) SectionTitle(l10n.offersTitle),
        for (final offer in state.offers)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: _OfferCard(offer),
          ),
      ],
    );
  }
}

class _OfferCard extends StatelessWidget {
  const _OfferCard(this.offer);

  final Offer offer;

  @override
  Widget build(BuildContext context) => Card(
    child: InkWell(
      onTap: () => openBooking(
        context,
        service: AppScope.read(context).serviceById(offer.serviceId),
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
                    context.text(offer.title),
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                Tag(
                  context.l10n.offerPercent('${offer.percent}'),
                  color: Tag.good,
                ),
              ],
            ),
            const SizedBox(height: 4),
            Text(context.text(offer.body)),
            const SizedBox(height: 4),
            Text(
              context.l10n.offerUntil(context.date(offer.lastDay)),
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

/// The maker wants this car back. It stays until the repair is done.
class RecallCard extends StatelessWidget {
  const RecallCard(this.vehicle, this.recall, {super.key});

  final Vehicle vehicle;
  final Recall recall;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final service = AppScope.of(context).serviceById(recall.serviceId);
    return Card(
      color: attentionColor,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              l10n.recallTitle(context.text(recall.title)),
              style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
            ),
            Text(context.join([vehicle.title, vehicle.plate])),
            const SizedBox(height: 6),
            Text(context.text(recall.body)),
            const SizedBox(height: 6),
            Text(
              service == null
                  ? context.join([l10n.recallFree, l10n.recallCall])
                  : l10n.recallFree,
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
            if (service != null) ...[
              const SizedBox(height: 12),
              FilledButton(
                onPressed: () =>
                    openBooking(context, service: service, vehicle: vehicle),
                child: Text(l10n.recallBook),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

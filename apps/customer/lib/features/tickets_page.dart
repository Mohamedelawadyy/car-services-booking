import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/models.dart';
import '../format.dart';
import '../widgets/common.dart';
import '../widgets/remote_photo.dart';

/// Complaints, and the center's answers.
class TicketsPage extends StatelessWidget {
  const TicketsPage({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return LoadedBuilder(
      load: AppScope.read(context).repository.tickets,
      builder: (context, tickets, reload) => Scaffold(
        appBar: AppBar(title: Text(l10n.complaints)),
        body: ListView(
          padding: const EdgeInsets.all(pagePadding),
          children: [
            if (tickets.isEmpty)
              EmptyMessage(
                icon: Icons.chat_outlined,
                text: l10n.complaintsEmpty,
              ),
            for (final ticket in tickets)
              Card(
                margin: const EdgeInsets.only(bottom: 12),
                child: ListTile(
                  title: Text(
                    ticket.subject,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  subtitle: Text(
                    context.join([
                      '${ticket.number}',
                      context.fullDate(ticket.updatedAt),
                    ]),
                  ),
                  trailing: _TicketTag(ticket.status),
                  onTap: () async {
                    await Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                        builder: (_) => TicketPage(ticket),
                      ),
                    );
                    reload();
                  },
                ),
              ),
            const SizedBox(height: 8),
            FilledButton.icon(
              onPressed: () async {
                await Navigator.push(
                  context,
                  MaterialPageRoute<void>(
                    builder: (_) => const NewTicketPage(),
                  ),
                );
                reload();
              },
              icon: const Icon(Icons.add),
              label: Text(l10n.newComplaint),
            ),
          ],
        ),
      ),
    );
  }
}

class _TicketTag extends StatelessWidget {
  const _TicketTag(this.status);

  final TicketStatus status;

  @override
  Widget build(BuildContext context) => Tag(
    context.ticketStatus(status),
    color: switch (status) {
      TicketStatus.waitingCustomer => Tag.warning,
      TicketStatus.resolved => Tag.good,
      _ => Tag.info,
    },
  );
}

class NewTicketPage extends StatefulWidget {
  const NewTicketPage({super.key});

  @override
  State<NewTicketPage> createState() => _NewTicketPageState();
}

class _NewTicketPageState extends State<NewTicketPage> {
  final _form = GlobalKey<FormState>();
  final _subject = TextEditingController();
  final _body = TextEditingController();
  Booking? _booking;
  var _busy = false;

  @override
  void dispose() {
    _subject.dispose();
    _body.dispose();
    super.dispose();
  }

  String? _long(String? text) =>
      (text ?? '').trim().length < 3 ? context.l10n.tooShort : null;

  Future<void> _send() async {
    if (!_form.currentState!.validate()) return;
    final repository = AppScope.read(context).repository;
    setState(() => _busy = true);
    await attempt(context, () async {
      final ticket = await repository.openTicket(
        subject: _subject.text.trim(),
        body: _body.text.trim(),
        booking: _booking,
      );
      if (!mounted) return;
      await Navigator.pushReplacement(
        context,
        MaterialPageRoute<void>(builder: (_) => TicketPage(ticket)),
      );
    });
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final visits = AppScope.of(context).bookings
        .where((b) => b.items.isNotEmpty);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.newComplaint)),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.all(pagePadding),
          children: [
            DropdownButtonFormField<Booking?>(
              isExpanded: true,
              initialValue: null,
              decoration: InputDecoration(labelText: l10n.complaintVisit),
              items: [
                DropdownMenuItem(child: Text(l10n.complaintNoVisit)),
                for (final visit in visits)
                  DropdownMenuItem(
                    value: visit,
                    child: Text(
                      context.join([
                        context.fullDate(visit.start),
                        visit.vehicle.title,
                      ]),
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
              ],
              onChanged: (booking) => _booking = booking,
            ),
            const SizedBox(height: 14),
            TextFormField(
              key: const Key('subject'),
              controller: _subject,
              maxLength: 150,
              decoration: InputDecoration(
                labelText: l10n.complaintSubject,
                counterText: '',
              ),
              validator: _long,
            ),
            const SizedBox(height: 14),
            TextFormField(
              key: const Key('body'),
              controller: _body,
              maxLines: 6,
              maxLength: 4000,
              decoration: InputDecoration(
                labelText: l10n.complaintBody,
                alignLabelWithHint: true,
                counterText: '',
              ),
              validator: _long,
            ),
            const SizedBox(height: 24),
            FilledButton(
              onPressed: _busy ? null : _send,
              child: Text(l10n.send),
            ),
          ],
        ),
      ),
    );
  }
}

class TicketPage extends StatefulWidget {
  const TicketPage(this.ticket, {super.key});

  final Ticket ticket;

  @override
  State<TicketPage> createState() => _TicketPageState();
}

class _TicketPageState extends State<TicketPage> {
  late var _ticket = widget.ticket;
  final _reply = TextEditingController();
  var _busy = false;

  @override
  void dispose() {
    _reply.dispose();
    super.dispose();
  }

  Future<void> _change(Future<Ticket> Function() action) async {
    setState(() => _busy = true);
    await attempt(context, () async => _ticket = await action());
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _send() async {
    final text = _reply.text.trim();
    if (text.isEmpty) return;
    final repository = AppScope.read(context).repository;
    await _change(() async {
      final written = await repository.writeToTicket(_ticket, text);
      _reply.clear();
      return written;
    });
  }

  Future<void> _addPhoto() async {
    final repository = AppScope.read(context).repository;
    // A smaller JPEG sends faster, and also turns iPhone's HEIC into JPEG.
    final photo = await ImagePicker().pickImage(
      source: ImageSource.gallery,
      maxWidth: 2000,
      maxHeight: 2000,
      imageQuality: 85,
    );
    if (photo == null || !mounted) return;
    final bytes = await photo.readAsBytes();
    await _change(() => repository.addTicketPhoto(_ticket, bytes));
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return Scaffold(
      appBar: AppBar(title: Text(l10n.complaints)),
      body: Column(
        children: [
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(pagePadding),
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        _ticket.subject,
                        style: const TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    _TicketTag(_ticket.status),
                  ],
                ),
                const SizedBox(height: 16),
                for (final message in _ticket.messages)
                  _MessageBubble(_ticket, message, key: ValueKey(message.id)),
              ],
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
              child: Row(
                children: [
                  IconButton(
                    tooltip: l10n.addPhoto,
                    onPressed: _busy ? null : _addPhoto,
                    icon: const Icon(Icons.add_photo_alternate_outlined),
                  ),
                  Expanded(
                    child: TextField(
                      key: const Key('reply'),
                      controller: _reply,
                      minLines: 1,
                      maxLines: 4,
                      maxLength: 4000,
                      decoration: InputDecoration(
                        hintText: l10n.writeReply,
                        counterText: '',
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: l10n.send,
                    onPressed: _busy ? null : _send,
                    icon: const Icon(Icons.send),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MessageBubble extends StatelessWidget {
  const _MessageBubble(this.ticket, this.message, {super.key});

  final Ticket ticket;
  final TicketMessage message;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final repository = AppScope.read(context).repository;
    return Align(
      alignment: message.fromCenter
          ? AlignmentDirectional.centerStart
          : AlignmentDirectional.centerEnd,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 300),
        child: Card(
          margin: const EdgeInsets.only(bottom: 12),
          color: message.fromCenter
              ? colors.surfaceContainer
              : Color.alphaBlend(
                  colors.primary.withValues(alpha: 0.1),
                  Colors.white,
                ),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (message.fromCenter)
                  Text(
                    context.l10n.theCenter,
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                if (message.body.isNotEmpty) Text(message.body),
                for (var index = 0; index < message.photos; index++)
                  RemotePhoto(
                    height: 160,
                    load: () => repository.ticketPhoto(ticket, message, index),
                  ),
                Text(
                  context.join([
                    context.fullDate(message.sentAt),
                    context.time(message.sentAt),
                  ]),
                  style: TextStyle(
                    fontSize: 12,
                    color: colors.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

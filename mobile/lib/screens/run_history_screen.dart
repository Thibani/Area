import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';

const fakeRuns = [
  {'id': 'r1', 'status': 'succeeded', 'createdAt': '2026-12-28T10:00:00Z'},
  {'id': 'r2', 'status': 'failed', 'createdAt': '2026-12-28T11:30:00Z'},
  {'id': 'r3', 'status': 'running', 'createdAt': '2026-12-29T09:15:00Z'},
];

class RunHistoryScreen extends StatelessWidget {
  final String workflowId;
  final String workflowName;

  const RunHistoryScreen({
    super.key,
    required this.workflowId,
    required this.workflowName,
  });

  IconData _statusIcon(String status) {
    switch (status) {
      case 'succeeded':
        return Icons.check_circle;
      case 'failed':
        return Icons.error;
      case 'running':
        return Icons.hourglass_top;
      default:
        return Icons.help_outline;
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    return Scaffold(
      appBar: AppBar(title: Text(workflowName)),
      // body: Center(child: Text(l10n.noRunHistory)),
      body: ListView.builder(
        itemCount: fakeRuns.length,
        itemBuilder: (context, index) {
          final run = fakeRuns[index];
          return ListTile(
            leading: Icon(_statusIcon(run['status']!)),
            title: Text(run['status']!),
            subtitle: Text(run['createdAt']!),
          );
        },
      ),
    );
  }
}

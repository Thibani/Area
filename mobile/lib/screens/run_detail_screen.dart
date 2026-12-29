import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';

class RunDetailScreen extends StatelessWidget {
  final Map<String, dynamic> run;

  const RunDetailScreen({super.key, required this.run});

  IconData _stepIcon(String status) {
    switch (status) {
      case 'succeeded':
        return Icons.check_circle;
      case 'failed':
        return Icons.error;
      case 'running':
        return Icons.hourglass_top;
      case 'retrying':
        return Icons.autorenew;
      case 'suspended':
        return Icons.pause_circle;
      default:
        return Icons.help_outline;
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final steps = run['steps'] as List<dynamic>;

    return Scaffold(
      appBar: AppBar(title: Text(l10n.runDetailTitle)),
      body: ListView.builder(
        itemCount: steps.length,
        itemBuilder: (context, index) {
          final step = steps[index];
          return ListTile(
            leading: Icon(_stepIcon(step['status'])),
            title: Text(step['nodeId']),
            subtitle: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${l10n.stepStatus(step['status'])} - ${l10n.stepAttempts(step['attempts'])}',
                ),
                if (step['error'] != null)
                  Text(
                    step['error'],
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

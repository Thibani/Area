import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';

class RunHistoryScreen extends StatelessWidget {
  final String workflowId;
  final String workflowName;

  const RunHistoryScreen({
    super.key,
    required this.workflowId,
    required this.workflowName,
  });

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    return Scaffold(
      appBar: AppBar(title: Text(workflowName)),
      body: Center(child: Text(l10n.noRunHistory)),
    );
  }
}

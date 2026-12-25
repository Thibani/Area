import 'package:flutter/material.dart';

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
    return Scaffold(
      appBar: AppBar(title: Text(workflowName)),
      body: const Center(child: Text('No run history yet')),
    );
  }
}

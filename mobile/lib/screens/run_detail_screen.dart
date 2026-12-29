import 'package:flutter/material.dart';

class RunDetailScreen extends StatelessWidget {
  final Map<String, dynamic> run;

  const RunDetailScreen({super.key, required this.run});

  @override
  Widget build(BuildContext context) {
    final steps = run['steps'] as List<dynamic>;

    return Scaffold(
      appBar: AppBar(title: Text(run['id'])),
      body: ListView.builder(
        itemCount: steps.length,
        itemBuilder: (context, index) {
          final step = steps[index];
          return ListTile(
            title: Text(step['nodeId']),
            subtitle: Text(step['status']),
          );
        },
      ),
    );
  }
}

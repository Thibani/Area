import 'package:flutter/material.dart';
import '../services/api_service.dart';
import 'run_history_screen.dart';

class WorkflowListScreen extends StatefulWidget {
  const WorkflowListScreen({super.key});

  @override
  State<WorkflowListScreen> createState() => _WorkflowListScreenState();
}

class _WorkflowListScreenState extends State<WorkflowListScreen> {
  List<dynamic> _workflows = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _loadWorkflows();
  }

  Future<void> _loadWorkflows() async {
    final workflows = await ApiService().getWorkflows();
    setState(() {
      _workflows = workflows;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    return Scaffold(
      appBar: AppBar(title: const Text('Workflows')),
      body: ListView.builder(
        itemCount: _workflows.length,
        itemBuilder: (context, index) {
          final w = _workflows[index];
          return ListTile(
            title: Text(w['name'] ?? 'Workflow'),
            onTap: () {
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (context) => RunHistoryScreen(
                    workflowId: w['id'],
                    workflowName: w['name'] ?? 'Workflow',
                  ),
                ),
              );
            },
            trailing: Switch(
              value: w['enabled'] ?? false,
              onChanged: (value) async {
                await ApiService().toggleWorkflow(w['id'], value);
                setState(() => w['enabled'] = value);
              },
            ),
          );
        },
      ),
    );
  }
}

import 'package:flutter/material.dart';
import '../services/api_service.dart';
import 'run_history_screen.dart';
import '../l10n/app_localizations.dart';

class WorkflowListScreen extends StatefulWidget {
  const WorkflowListScreen({super.key});

  @override
  State<WorkflowListScreen> createState() => _WorkflowListScreenState();
}

class _WorkflowListScreenState extends State<WorkflowListScreen> {
  List<dynamic> _workflows = [];
  bool _loading = true;
  bool _error = false;

  @override
  void initState() {
    super.initState();
    _loadWorkflows();
  }

  Future<void> _loadWorkflows() async {
    try {
      final workflows = await ApiService().getWorkflows();
      setState(() {
        _workflows = workflows;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = true;
        _loading = false;
      });
    }
  }

  void _retry() {
    setState(() {
      _loading = true;
      _error = false;
    });
    _loadWorkflows();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    if (_loading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (_error) {
      return Scaffold(
        appBar: AppBar(title: Text(l10n.workflowsTitle)),
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(l10n.loadWorkflowsError),
              const SizedBox(height: 16),
              ElevatedButton(onPressed: _retry, child: Text(l10n.retryButton)),
            ],
          ),
        ),
      );
    }
    return Scaffold(
      appBar: AppBar(title: Text(l10n.workflowsTitle)),
      body: ListView.builder(
        itemCount: _workflows.length,
        itemBuilder: (context, index) {
          final w = _workflows[index];
          final name = w['name'] ?? l10n.unnamedWorkflow;

          return ListTile(
            title: Text(name),
            onTap: () {
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (context) =>
                      RunHistoryScreen(workflowId: w['id'], workflowName: name),
                ),
              );
            },
            trailing: Semantics(
              label: l10n.toggleWorkflowLabel(name),
              child: Switch(
                value: w['enabled'] ?? false,
                onChanged: (value) async {
                  await ApiService().toggleWorkflow(w['id'], value);
                  setState(() => w['enabled'] = value);
                },
              ),
            ),
          );
        },
      ),
    );
  }
}

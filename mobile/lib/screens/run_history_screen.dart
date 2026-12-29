import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';
import '../services/api_service.dart';
import 'run_detail_screen.dart';

class RunHistoryScreen extends StatefulWidget {
  final String workflowId;
  final String workflowName;

  const RunHistoryScreen({
    super.key,
    required this.workflowId,
    required this.workflowName,
  });

  @override
  State<RunHistoryScreen> createState() => _RunHistoryScreenState();
}

class _RunHistoryScreenState extends State<RunHistoryScreen> {
  List<dynamic> _runs = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _loadRuns();
  }

  Future<void> _loadRuns() async {
    final runs = await ApiService().getRuns(widget.workflowId);
    setState(() {
      _runs = runs;
      _loading = false;
    });
  }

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

  String _formatDate(BuildContext context, String isoDate) {
    final date = DateTime.parse(isoDate).toLocal();
    final loc = MaterialLocalizations.of(context);
    final day = loc.formatShortDate(date);
    final time = loc.formatTimeOfDay(TimeOfDay.fromDateTime(date));

    return '$day - $time';
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    return Scaffold(
      appBar: AppBar(title: Text(widget.workflowName)),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _runs.isEmpty
          ? Center(child: Text(l10n.noRunHistory))
          : ListView.builder(
              itemCount: _runs.length,
              itemBuilder: (context, index) {
                final run = _runs[index];
                return ListTile(
                  leading: Icon(_statusIcon(run['status'])),
                  title: Text(l10n.runStatus(run['status'])),
                  subtitle: Text(_formatDate(context, run['createdAt'])),
                  onTap: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (context) => RunDetailScreen(run: run),
                      ),
                    );
                  },
                );
              },
            ),
    );
  }
}

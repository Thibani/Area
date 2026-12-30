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
  bool _error = false;

  @override
  void initState() {
    super.initState();
    _loadRuns();
  }

  Future<void> _loadRuns() async {
    try {
      final runs = await ApiService().getRuns(widget.workflowId);
      setState(() {
        _runs = runs;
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
    _loadRuns();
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

  Widget _buildBody(BuildContext context, AppLocalizations l10n) {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(l10n.loadRunsError),
            const SizedBox(height: 16),
            ElevatedButton(onPressed: _retry, child: Text(l10n.retryButton)),
          ],
        ),
      );
    }
    if (_runs.isEmpty) {
      return Center(child: Text(l10n.noRunHistory));
    }
    return ListView.builder(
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
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    return Scaffold(
      appBar: AppBar(title: Text(widget.workflowName)),
      body: _buildBody(context, l10n),
    );
  }
}

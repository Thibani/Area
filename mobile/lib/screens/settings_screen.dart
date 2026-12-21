import 'package:flutter/material.dart';
import '../services/storage_service.dart';
import '../l10n/app_localizations.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final _controller = TextEditingController();
  final _storage = StorageService();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final url = _controller.text.trim();
    if (url.isEmpty) return;
    await _storage.saveServerUrl(url);
    if (mounted) {
      Navigator.pushReplacementNamed(context, '/login');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(AppLocalizations.of(context)!.serverAddressTitle)),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          children: [
            Semantics(
              label: 'Server address input',
              child: TextField(
                controller: _controller,
                decoration: InputDecoration(
                  labelText: AppLocalizations.of(context)!.serverAddressLabel,
                  hintText: 'http://192.168.1.1:8080',
                ),
              ),
            ),
            const SizedBox(height: 16),
            Semantics(
              label: 'Save server address',
              child: ElevatedButton(
                onPressed: _save,
                child: Text(AppLocalizations.of(context)!.saveButton),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

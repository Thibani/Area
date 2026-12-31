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
    final l10n = AppLocalizations.of(context)!;
    return Scaffold(
      appBar: AppBar(title: Text(l10n.serverAddressTitle)),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          children: [
            Semantics(
              label: l10n.serverAddressInputLabel,
              child: TextField(
                controller: _controller,
                decoration: InputDecoration(
                  labelText: l10n.serverAddressLabel,
                  hintText: 'http://192.168.1.1:8080',
                ),
              ),
            ),
            const SizedBox(height: 16),
            Semantics(
              label: l10n.saveServerAddressLabel,
              child: ElevatedButton(
                onPressed: _save,
                child: Text(l10n.saveButton),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

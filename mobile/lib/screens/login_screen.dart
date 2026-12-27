import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/api_service.dart';
import '../services/storage_service.dart';
import '../l10n/app_localizations.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {

  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  String? _error;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _login() async {
    final l10n = AppLocalizations.of(context)!;
    final email = _emailController.text.trim();
    final password = _passwordController.text;

    try {
      final token = await ApiService().login(email, password);
      await StorageService().saveToken(token);
      if (mounted) Navigator.pushReplacementNamed(context, '/workflows');
    } catch (e) {
      setState(() => _error = l10n.invalidCredentials);
    }
  }

  Future<void> _loginWithGoogle() async {
    final l10n = AppLocalizations.of(context)!;

    try {
      final token = await ApiService().loginWithGoogle();
      await StorageService().saveToken(token);
      if (mounted) Navigator.pushReplacementNamed(context, '/workflows');
    } on PlatformException catch (e) {
      // The user closed the browser: not an error
      if (e.code != 'CANCELED') {
        setState(() => _error = l10n.googleFailed);
      }
    } on GoogleLoginError catch (e) {
      setState(() => _error = e.code == 'email_taken'
          ? l10n.emailTaken
          : l10n.googleFailed);
    } catch (e) {
      setState(() => _error = l10n.googleFailed);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    return Scaffold(
      appBar: AppBar(title: Text(l10n.loginTitle)),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          children: [
            Semantics(
              label: l10n.emailInputLabel,
              child: TextField(
                controller: _emailController,
                decoration: InputDecoration(labelText: l10n.emailLabel),
              ),
            ),
            Semantics(
              label: l10n.passwordInputLabel,
              child: TextField(
                controller: _passwordController,
                decoration: InputDecoration(labelText: l10n.passwordLabel),
                obscureText: true,
              ),
            ),
            Semantics(
              label: l10n.loginButtonLabel,
              child: ElevatedButton(
                onPressed: _login,
                child: Text(l10n.loginButton),
              ),
            ),
            Semantics(
              label: l10n.googleLoginLabel,
              child: OutlinedButton(
                onPressed: _loginWithGoogle,
                child: Text(l10n.googleButton),
              ),
            ),
            if (_error != null)
              Text(_error!, style: const TextStyle(color: Colors.red)),
          ],
        ),
      )
    );
  }
}

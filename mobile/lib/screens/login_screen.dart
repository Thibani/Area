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
    final email = _emailController.text.trim();
    final password = _passwordController.text;
    try {
      final token = await ApiService().login(email, password);
      await StorageService().saveToken(token);
      if (mounted) Navigator.pushReplacementNamed(context, '/workflows');
    } catch (e) {
      setState(() => _error = 'Invalid email or password');
    }
  }

  Future<void> _loginWithGoogle() async {
    try {
      final token = await ApiService().loginWithGoogle();
      await StorageService().saveToken(token);
      if (mounted) Navigator.pushReplacementNamed(context, '/workflows');
    } on PlatformException catch (e) {
      // The user closed the browser: not an error
      if (e.code != 'CANCELED') {
        setState(() => _error = 'Google sign-in failed');
      }
    } on GoogleLoginError catch (e) {
      setState(() => _error = e.code == 'email_taken'
          ? 'This email already has an account: sign in with your password'
          : 'Google sign-in failed');
    } catch (e) {
      setState(() => _error = 'Google sign-in failed');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(AppLocalizations.of(context)!.loginTitle)),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          children: [
            Semantics(
              label: 'Email input',
              child: TextField(
                controller: _emailController,
                decoration: InputDecoration(labelText: AppLocalizations.of(context)!.emailLabel),
              ),
            ),
            Semantics(
              label: 'Password input',
              child: TextField(
                controller: _passwordController,
                decoration: InputDecoration(labelText: AppLocalizations.of(context)!.passwordLabel),
                obscureText: true,
              ),
            ),
            Semantics(
              label: 'Login button',
              child: ElevatedButton(
                onPressed: _login,
                child: Text(AppLocalizations.of(context)!.loginButton),
              ),
            ),
            Semantics(
              label: 'Google login',
              child: OutlinedButton(
                onPressed: _loginWithGoogle,
                child: Text(AppLocalizations.of(context)!.googleButton),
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

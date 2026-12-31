import 'package:flutter/material.dart';
import 'screens/settings_screen.dart';
import 'screens/login_screen.dart';
import 'screens/home_screen.dart';
import 'screens/workflow_list_screen.dart';
import 'services/storage_service.dart';
import 'l10n/app_localizations.dart';

void main() {
  runApp(const AreaApp());
}

class AreaApp extends StatelessWidget {
  const AreaApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Area',
      routes: {
        '/settings': (_) => const SettingsScreen(),
        '/login': (_) => const LoginScreen(),
        '/home': (_) => const HomeScreen(),
        '/workflows': (_) => const WorkflowListScreen(),
      },
      home: const AppRouter(),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
    );
  }
}

class AppRouter extends StatefulWidget {
  const AppRouter({super.key});

  @override
  State<AppRouter> createState() => _AppRouterState();
}

class _AppRouterState extends State<AppRouter> {
  final _storage = StorageService();

  @override
  void initState() {
    super.initState();
    _redirect();
  }

  Future<void> _redirect() async {
    final url = await _storage.getServerUrl();
    if (!mounted) return;
    if (url == null || url.isEmpty) {
      Navigator.pushReplacementNamed(context, '/settings');
    } else {
      Navigator.pushReplacementNamed(context, '/login');
    }
  }

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: Center(child: CircularProgressIndicator()),
    );
  }
}

// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for French (`fr`).
class AppLocalizationsFr extends AppLocalizations {
  AppLocalizationsFr([String locale = 'fr']) : super(locale);

  @override
  String get loginTitle => 'Connexion';

  @override
  String get emailLabel => 'Email';

  @override
  String get passwordLabel => 'Mot de passe';

  @override
  String get loginButton => 'Se connecter';

  @override
  String get googleButton => 'Continuer avec Google';

  @override
  String get emailInputLabel => 'Email';

  @override
  String get passwordInputLabel => 'Mot de passe';

  @override
  String get loginButtonLabel => 'Se connecter';

  @override
  String get googleLoginLabel => 'Se connecter avec Google';

  @override
  String get serverAddressInputLabel => 'Adresse du serveur';

  @override
  String get saveServerAddressLabel => 'Enregistrer l\'adresse du serveur';

  @override
  String get homeTitle => 'Accueil';

  @override
  String get serverAddressLabel => 'Adresse du serveur';

  @override
  String get saveButton => 'Enregistrer';

  @override
  String get serverAddressTitle => 'Adresse du serveur';

  @override
  String get invalidCredentials => 'Email ou mot de passe incorrect';

  @override
  String get googleFailed => 'Connexion Google échouée';

  @override
  String get emailTaken =>
      'Cet email a déjà un compte : connectez-vous avec votre mot de passe';

  @override
  String get workflowsTitle => 'Workflows';

  @override
  String get unnamedWorkflow => 'Workflow';

  @override
  String get noRunHistory => 'Aucune exécution pour le moment';

  @override
  String get loadRunsError => 'Impossible de charger l\'historique';

  @override
  String get loadWorkflowsError => 'Impossible de charger vos workflows';

  @override
  String get retryButton => 'Réessayer';

  @override
  String runStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'succeeded': 'Réussi',
      'failed': 'Échoué',
      'running': 'En cours',
      'suspended': 'En pause',
      'rejected': 'Rejeté',
      'other': 'Inconnu',
    });
    return '$_temp0';
  }

  @override
  String get runDetailTitle => 'Détail de l\'exécution';

  @override
  String stepStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'succeeded': 'Réussie',
      'failed': 'Échouée',
      'running': 'En cours',
      'retrying': 'Nouvelle tentative',
      'suspended': 'En attente de validation',
      'other': 'Inconnue',
    });
    return '$_temp0';
  }

  @override
  String stepAttempts(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count tentatives',
      one: '1 tentative',
    );
    return '$_temp0';
  }

  @override
  String toggleWorkflowLabel(String name) {
    return 'Activer $name';
  }
}

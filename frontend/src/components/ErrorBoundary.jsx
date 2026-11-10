import { Component } from "react";
import { Erreur500, codeIncident } from "../etats/Etats";

// Empêche qu'une erreur React n'affiche une page blanche. Depuis la refonte
// (ADR-007, phase 1·d), c'est l'écran « Un petit souci chez nous » de la
// maquette Etats-erreurs. Il porte un code court, écrit aussi dans la
// console : le support peut retrouver l'erreur sans faire décrire l'écran.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { erreur: null, code: "" };
  }

  static getDerivedStateFromError(erreur) {
    return { erreur, code: codeIncident() };
  }

  componentDidCatch(erreur, info) {
    // eslint-disable-next-line no-console
    console.error(`Erreur interface [${this.state.code}] :`, erreur, info);
  }

  render() {
    if (this.state.erreur) return <Erreur500 code={this.state.code} />;
    return this.props.children;
  }
}
